export function uploadBinary(url: string, headers: Record<string, string>, binary: File, onProgress: (percent: number) => void, createXhr: () => XMLHttpRequest = () => new XMLHttpRequest()): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = createXhr();
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100)); };
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Storage upload failed (${xhr.status}).`));
    xhr.onerror = () => reject(new Error('Storage upload failed. Check your connection.'));
    xhr.onabort = () => reject(new Error('Upload cancelled.'));
    xhr.open('PUT', url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.send(binary);
  });
}
