// CockpitCAD: private model storage. Credentials live only in this instance.
const root = 'https://api.github.com/repos/mailito76/CockpitCAD-Models';
export type Model = { path: string; content: string; sha: string };
export class GitHubModels {
  #token: string;
  constructor(token: string) { this.#token = token.trim(); }
  disconnect() { this.#token = ''; }
  private async request(path: string, method = 'GET', body?: object) {
    if (!this.#token) throw new Error('Connect to GitHub first.');
    const response = await fetch(root + path, {
      method, cache: 'no-store', redirect: 'error', credentials: 'omit',
      headers: { Authorization: 'Bearer ' + this.#token,
        Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    if (!response.ok) {
      if (response.status === 409 || response.status === 422)
        throw new Error('Save rejected. Check for a newer revision or an existing filename before retrying.');
      throw new Error('GitHub request failed (' + response.status + ').');
    }
    return response.json();
  }
  private filePath(path: string) {
    const parts = path.split('/');
    if (!path.endsWith('.scad') || parts.some(p => !p || p === '.' || p === '..' || p.startsWith('.') || /[\\\u0000-\u001f]/.test(p)))
      throw new Error('Use a relative .scad model path.');
    return '/contents/' + parts.map(encodeURIComponent).join('/');
  }
  async connect() {
    const repo = await this.request('');
    if (!repo.private || repo.full_name.toLowerCase() !== 'mailito76/cockpitcad-models')
      throw new Error('Unexpected model repository.');
  }
  async folders(): Promise<string[]> {
    const tree = await this.request('/git/trees/main?recursive=1');
    if (tree.truncated) throw new Error('Repository listing is incomplete.');
    return tree.tree.filter((e: any) => e.type === 'tree').map((e: any) => e.path).sort();
  }
  async list(): Promise<string[]> {
    const tree = await this.request('/git/trees/main?recursive=1');
    if (tree.truncated) throw new Error('Repository listing is incomplete.');
    return tree.tree.filter((e: any) => e.type === 'blob' && e.path.endsWith('.scad')).map((e: any) => e.path).sort();
  }
  async history(path: string): Promise<{sha:string; message:string; date:string}[]> {
    this.filePath(path);
    const commits = await this.request('/commits?sha=main&per_page=50&path=' + encodeURIComponent(path));
    return commits.map((c: any) => ({sha:c.sha, message:c.commit.message, date:c.commit.author.date}));
  }
  async open(path: string, ref = 'main'): Promise<Model> {
    const file = await this.request(this.filePath(path) + '?ref=' + encodeURIComponent(ref));
    if (file.type !== 'file' || file.encoding !== 'base64') throw new Error('Unsupported model file.');
    const bytes = Uint8Array.from(atob(file.content.replace(/\s/g, '')), c => c.charCodeAt(0));
    return { path, content: new TextDecoder('utf-8', { fatal: true }).decode(bytes), sha: file.sha };
  }
  async save(path: string, content: string, message: string, sha?: string): Promise<Model> {
    if (!message.trim()) throw new Error('Enter a revision description.');
    const bytes = new TextEncoder().encode(content);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const result = await this.request(this.filePath(path), 'PUT', {
      branch: 'main', message: message.trim(), content: btoa(binary), ...(sha ? { sha } : {})
    });
    return { path, content, sha: result.content.sha };
  }
}
