# Submission status

Student: Âu Gia Phúc  
Student ID: 24521368  
Project: Lab 6 Social Evidence Feed

The local source includes the three sprint implementations and verification workflow. The original Lab 5 directory was not modified. Actual local verification is summarized in [TEST_RESULTS.md](TEST_RESULTS.md).

## Git checkpoint plan

- `sprint-1` should point to the existing genuine checkpoint `1865a53` (`Complete Lab 6 Sprint 1 Social Evidence Feed`).
- Sprint 2 source changes and Sprint 3 source changes are in the current workspace, but this environment denied writes to `.git/index` (`Permission denied` when Git attempted to create `.git/index.lock`); commits and branch refs could not be created here. The current tracked branch remains `sprint-2`, based on the Sprint 1 commit, with all Sprint 2 and Sprint 3 work uncommitted in the working tree.
- GitHub CLI is unavailable, no remote is configured, and the connector has no repository-creation operation. No GitHub repository URL, branches or Actions status are claimed.
- The historical Sprint 1 commit tracks generated Chrome profile databases (`Cookies`, `Login Data`, `History` and related files). Their contents were not read, but they may contain private browsing/session data. Do not publish/push the history until it is reviewed and sanitized. The `.gitignore` and clean ZIP now exclude the profile for future snapshots; this does not remove the data from the Sprint 1 commit. Removing it from all history would change the checkpoint hash.

## Archive

The verified clean archive is `C:\Users\ADMIN\Desktop\lab6-social-evidence\Lab6_24521368_AuGiaPhuc.zip` (91 files). It excludes local dependencies, Git internals, generated assets, caches and real environment files. The managed filesystem only permits writing inside the workspace; copying the archive to the Desktop root must be done from a PowerShell session with Desktop write access.

## Before submission

1. Create the private `lab6-social-evidence` repository in the authenticated GitHub account.
2. Enable Git write access to the local `.git` directory, then create the Sprint 2 and Sprint 3 commits and refs without rewriting the Sprint 1 commit.
3. Add the new remote, push `sprint-1`, `sprint-2`, `sprint-3` and `main`, then inspect the Actions run. Do not mark the project production ready while the critical audit findings remain.
