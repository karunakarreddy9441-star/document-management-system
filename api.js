// Small helper used by every page to talk to the backend.
window.API = (function () {
  const KEY = 'dms_token';
  const token = () => localStorage.getItem(KEY);

  function logout() {
    localStorage.removeItem(KEY);
    window.location.href = '/login';
  }

  async function request(url, options) {
    const opts = options || {};
    const headers = {};
    if (token()) headers.Authorization = 'Bearer ' + token();
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

    const res = await fetch(url, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });

    let data = null;
    try { data = await res.json(); } catch (e) { /* no JSON body */ }

    if (res.status === 401 && token()) { logout(); throw new Error('Session expired'); }
    if (!res.ok) throw new Error((data && data.message) || 'Request failed');
    return data;
  }

  // Downloads a protected file as a Blob (needs the Authorization header)
  async function blob(url) {
    const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token() } });
    if (res.status === 401) { logout(); throw new Error('Session expired'); }
    if (!res.ok) {
      let msg = 'Could not load file';
      try { msg = (await res.json()).message || msg; } catch (e) { /* ignore */ }
      throw new Error(msg);
    }
    return res.blob();
  }

  // Upload with progress (fetch cannot report upload progress, XMLHttpRequest can)
  function upload(url, formData, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url);
      xhr.setRequestHeader('Authorization', 'Bearer ' + token());
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText); } catch (e) { /* ignore */ }
        if (xhr.status >= 200 && xhr.status < 300) resolve(data);
        else if (xhr.status === 401) { logout(); reject(new Error('Session expired')); }
        else reject(new Error(data.message || 'Upload failed'));
      };
      xhr.onerror = () => reject(new Error('Network error. Is the server running?'));
      xhr.send(formData);
    });
  }

  return { KEY, token, logout, request, blob, upload };
})();
