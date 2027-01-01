import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export type Finding = { file: string; line: number; severity: 'error' | 'warning'; rule: string; message: string; suggestion: string };
export type AuditResult = { scanned: number; findings: Finding[] };

const SKIP = new Set(['.git', 'node_modules', '.npm-cache', 'dist', 'build', 'coverage', 'playwright-report', 'test-results', '.vite', '.next']);
const CODE_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
const TEXT_EXT = new Set([...CODE_EXT, '.json', '.html', '.css', '.md', '.yml', '.yaml', '.env']);
const PROJECT_ROOT = realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const SECRET_PATTERNS: Array<[string, RegExp]> = [
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g],
  ['cloud-access-key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g],
  ['firebase-private-key', /"private_key"\s*:\s*"(?:\\n|.){40,}?-----END [A-Z ]*PRIVATE KEY-----/g],
  ['generic-secret-assignment', /\b(?:api[_-]?key|secret|password|client[_-]?secret|access[_-]?token)\s*[:=]\s*["'`]([^\s"'`]{12,})["'`]/gi],
  ['dotenv-secret-assignment', /^\s*(?:[A-Z0-9_]*(?:KEY|SECRET|PASSWORD|TOKEN|CREDENTIAL)[A-Z0-9_]*)\s*=\s*[^\s#]{12,}\s*$/gi],
  ['github-token', /\b(?:gh[pousr]_[A-Za-z0-9_]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/g],
  ['cloudflare-token', /\b[A-Za-z0-9_-]{40}\b/g],
];

function inside(root: string, candidate: string): boolean {
  const rel = path.relative(root, candidate);
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}

function walk(root: string, current = root, files: string[] = []): string[] {
  for (const entry of readdirSync(current, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    if (entry.name.startsWith('.env') && entry.name !== '.env.example' && !entry.isFile()) continue;
    const absolute = path.join(current, entry.name);
    const relative = path.relative(root, absolute).replaceAll(path.sep, '/');
    if (['scripts/video-generator/profile', 'scripts/video-generator/downloads'].includes(relative)) continue;
    if (relative === 'scripts/video-generator/chrome-output.html') continue;
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) walk(root, absolute, files);
    else if (entry.isFile() && (TEXT_EXT.has(path.extname(entry.name).toLowerCase()) || entry.name === '.env' || entry.name.startsWith('.env.') && entry.name !== '.env.example')) files.push(absolute);
  }
  return files;
}

export function resolveWorkspace(requested = PROJECT_ROOT): string {
  const root = realpathSync(requested);
  const allowed = PROJECT_ROOT;
  if (!inside(allowed, root)) throw new Error('Filesystem scans are restricted to this project workspace.');
  if (!existsSync(path.join(root, 'package.json')) || !existsSync(path.join(root, '.gitignore'))) throw new Error('Scan root must be a project workspace root.');
  return root;
}

export function checkEnvLeaks(requested?: string): AuditResult {
  const root = resolveWorkspace(requested);
  const findings: Finding[] = [];
  const files = walk(root);
  const tracked = execFileSync('git', ['-C', root, 'ls-files', '--cached', '--', '*.env', '**/*.env', '.env.*', '**/.env.*'], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
  for (const file of tracked) {
    if (path.basename(file) === '.env.example') continue;
    findings.push({ file, line: 1, severity: 'error', rule: 'tracked-private-env', message: 'A private environment file is tracked by Git.', suggestion: 'Remove it from Git history and keep only a safe .env.example.' });
  }
  for (const absolute of files) {
    const rel = path.relative(root, absolute).replaceAll(path.sep, '/');
    const body = readFileSync(absolute, 'utf8');
    const lines = body.split(/\r?\n/);
    lines.forEach((line, index) => {
      if (/(?:example|placeholder|replace[_ -]?me|your[_ -]?|dummy|changeme)/i.test(line)) return;
      for (const [rule, pattern] of SECRET_PATTERNS) {
        pattern.lastIndex = 0;
        const matches = [...line.matchAll(pattern)];
        if (rule === 'cloudflare-token' && (!/secret|token|credential/i.test(line) || /[a-f0-9]{40}/i.test(line))) continue;
        if (matches.length) findings.push({ file: rel, line: index + 1, severity: 'error', rule, message: `Potential secret detected (${rule}); value redacted.`, suggestion: 'Move credentials to an ignored backend environment file and rotate exposed values.' });
      }
      if (rel.startsWith('frontend/') && /(?:import\.meta\.env|process\.env|Deno\.env)\s*(?:\.\s*|\[\s*['"`])(?:R2_(?:ACCESS|SECRET)|FIREBASE_ADMIN|SERVICE_ACCOUNT|MONGODB_URI|PUSHER_SECRET)/i.test(line)) {
        findings.push({ file: rel, line: index + 1, severity: 'error', rule: 'backend-credential-in-frontend', message: 'A backend-only credential name appears in frontend source.', suggestion: 'Keep this configuration on the server and expose only public client configuration.' });
      }
    });
    if (CODE_EXT.has(path.extname(absolute).toLowerCase())) {
      const source = ts.createSourceFile(absolute, body, ts.ScriptTarget.Latest, true, /\.tsx?$/.test(absolute) ? ts.ScriptKind.TSX : ts.ScriptKind.JS);
      const visitSecrets = (node: ts.Node): void => {
        const candidate = ts.isVariableDeclaration(node) ? node : ts.isPropertyAssignment(node) ? node : undefined;
        if (candidate) {
          const name = ts.isIdentifier(candidate.name) || ts.isStringLiteral(candidate.name) ? candidate.name.text : '';
          const initializer = candidate.initializer;
          if (/(?:private[_-]?key|client[_-]?secret|password|access[_-]?token|api[_-]?secret|service[_-]?account)/i.test(name) && initializer && (ts.isStringLiteral(initializer) || ts.isNoSubstitutionTemplateLiteral(initializer)) && initializer.text.length >= 12 && !/(?:example|placeholder|replace[_ -]?me|your[_ -]?|dummy|changeme)/i.test(initializer.text)) {
            const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
            findings.push({ file: rel, line, severity: 'error', rule: 'ast-secret-literal', message: 'A secret-like property is assigned a string literal; value redacted.', suggestion: 'Load private credentials from an ignored backend environment file.' });
          }
        }
        ts.forEachChild(node, visitSecrets);
      };
      visitSecrets(source);
    }
  }
  return { scanned: files.length, findings };
}

function attr(node: ts.JsxOpeningLikeElement, name: string): ts.JsxAttribute | undefined {
  return node.attributes.properties.find((item): item is ts.JsxAttribute => ts.isJsxAttribute(item) && ts.isIdentifier(item.name) && item.name.text === name);
}

function attrString(node: ts.JsxOpeningLikeElement, name: string): string | undefined {
  const value = attr(node, name)?.initializer;
  return value && ts.isStringLiteral(value) ? value.text : undefined;
}

function matchingId(label: ts.JsxAttribute | undefined, id: ts.JsxAttribute | undefined): boolean {
  if (!label || !id) return false;
  const value = (attribute: ts.JsxAttribute) => attribute.initializer && ts.isJsxExpression(attribute.initializer) && attribute.initializer.expression
    ? attribute.initializer.expression.getText()
    : attribute.initializer && ts.isStringLiteral(attribute.initializer) ? attribute.initializer.text : undefined;
  const target = value(label);
  return target !== undefined && target === value(id);
}

function hasTextChild(node: ts.JsxOpeningLikeElement): boolean {
  if (!ts.isJsxOpeningElement(node)) return false;
  const hasLiteral = (expression: ts.Expression): boolean => {
    if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) return expression.text.trim().length > 0;
    if (ts.isConditionalExpression(expression)) return hasLiteral(expression.whenTrue) || hasLiteral(expression.whenFalse);
    if (ts.isBinaryExpression(expression)) return hasLiteral(expression.left) || hasLiteral(expression.right);
    return false;
  };
  const hasText = (child: ts.JsxChild): boolean => {
    if (ts.isJsxText(child)) return child.text.trim().length > 0;
    if (ts.isJsxElement(child)) return child.children.some(hasText);
    if (ts.isJsxExpression(child) && child.expression) return hasLiteral(child.expression);
    return false;
  };
  return node.parent.children.some(hasText);
}

function hasAccessibleNameAttribute(node: ts.JsxOpeningLikeElement): boolean {
  return ['aria-label', 'aria-labelledby', 'title'].some((name) => {
    const value = attr(node, name)?.initializer;
    if (!value) return false;
    if (ts.isStringLiteral(value)) return value.text.trim().length > 0;
    return ts.isJsxExpression(value) && Boolean(value.expression);
  });
}

function interactiveAncestor(node: ts.Node): string | undefined {
  const interactive = new Set(['button', 'a', 'input', 'select', 'textarea', 'summary']);
  let current: ts.Node | undefined = node.parent;
  let ownElement = true;
  while (current) {
    if (ts.isJsxElement(current) && ownElement) ownElement = false;
    else if (ts.isJsxElement(current) && ts.isIdentifier(current.openingElement.tagName) && interactive.has(current.openingElement.tagName.text)) return current.openingElement.tagName.text;
    current = current.parent;
  }
  return undefined;
}

export function auditWcagButtons(requested?: string): AuditResult {
  const root = resolveWorkspace(requested);
  const frontend = path.join(root, 'frontend', 'src');
  if (!inside(root, frontend) || !existsSync(frontend)) throw new Error('Frontend source directory is unavailable inside the workspace.');
  const files = walk(frontend).filter((file) => CODE_EXT.has(path.extname(file).toLowerCase()));
  const findings: Finding[] = [];
  for (const absolute of files) {
    const rel = path.relative(root, absolute).replaceAll(path.sep, '/');
    const text = readFileSync(absolute, 'utf8');
    const sf = ts.createSourceFile(absolute, text, ts.ScriptTarget.Latest, true, absolute.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const elements: ts.JsxOpeningLikeElement[] = [];
    const labelNodes: ts.JsxOpeningLikeElement[] = [];
    const visit = (node: ts.Node): void => {
      if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && ts.isIdentifier(node.tagName)) {
        elements.push(node);
        if (node.tagName.text === 'label') labelNodes.push(node);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
    for (const el of elements) {
      const tag = ts.isIdentifier(el.tagName) ? el.tagName.text : '';
      const line = sf.getLineAndCharacterOfPosition(el.getStart(sf)).line + 1;
      const has = (name: string) => attr(el, name) !== undefined;
      const click = has('onClick');
      const named = hasAccessibleNameAttribute(el) || hasTextChild(el);
      if (tag === 'div' && click) findings.push({ file: rel, line, severity: 'error', rule: 'clickable-div', message: 'A div has an onClick handler.', suggestion: 'Use a native button or link so keyboard and assistive technology semantics work.' });
      if (tag === 'button' && !named) findings.push({ file: rel, line, severity: 'error', rule: 'unnamed-button', message: 'Button has no detectable accessible name.', suggestion: 'Add visible text or a descriptive aria-label.' });
      const ancestor = interactiveAncestor(el);
      if (['button', 'a', 'input', 'select', 'textarea', 'summary'].includes(tag) && ancestor) findings.push({ file: rel, line, severity: 'error', rule: 'nested-interactive', message: `${tag} is nested inside interactive ${ancestor}.`, suggestion: 'Rework the controls so interactive elements do not contain other interactive elements.' });
      if (['input', 'select', 'textarea'].includes(tag)) {
        const type = attrString(el, 'type');
        if (type !== 'hidden' && !has('aria-label') && !has('aria-labelledby')) {
          const id = attr(el, 'id');
          const nested = ts.isJsxOpeningElement(el) && ts.isJsxElement(el.parent.parent) && ts.isIdentifier(el.parent.parent.openingElement.tagName) && el.parent.parent.openingElement.tagName.text === 'label';
          const associated = labelNodes.some((label) => matchingId(attr(label, 'htmlFor'), id));
          if (!associated && !nested) findings.push({ file: rel, line, severity: 'error', rule: 'unlabelled-control', message: `${tag} has no associated accessible label.`, suggestion: 'Associate a label using htmlFor/id or aria-label.' });
        }
      }
      if (has('aria-pressed')) {
        const val = attr(el, 'aria-pressed')?.initializer;
        const valid = val && (ts.isJsxExpression(val) || ts.isStringLiteral(val) && ['true', 'false', 'mixed'].includes(val.text));
        if (tag !== 'button' || !valid) findings.push({ file: rel, line, severity: 'error', rule: 'invalid-aria-pressed', message: 'aria-pressed is invalid on this element or has an invalid value.', suggestion: 'Use aria-pressed="true", "false", or "mixed" on a toggle button.' });
      }
      if (tag === 'button' && attrString(el, 'type') === undefined && /.(?:tsx|jsx)$/.test(absolute)) {
        // Default submit behavior is contextual; only report elements inside a form is handled by consumers.
      }
    }
  }
  return { scanned: files.length, findings };
}
