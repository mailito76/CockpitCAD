import React, { useContext, useRef, useState } from 'react';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { ModelContext } from './contexts';
import { GitHubModels, type Model as RemoteModel } from '../github/models';

export default function GitHubPanel() {
  const model = useContext(ModelContext);
  const latest = useRef(model);
  latest.current = model;
  const client = useRef<GitHubModels | null>(null);
  const password = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [status, setStatus] = useState('');
  const [files, setFiles] = useState<string[]>([]);
  const [selected, setSelected] = useState('');
  const [historyPath, setHistoryPath] = useState('');
  const [revisions, setRevisions] = useState<{sha:string; message:string; date:string}[]>([]);
  const [revision, setRevision] = useState('');
  const [historical, setHistorical] = useState<RemoteModel | null>(null);
  const [head, setHead] = useState<RemoteModel | null>(null);
  function showHistory() { void run(async () => {
    const p = selected || remote?.path;
    if (!p) return;
    const [items, current] = await Promise.all([api().history(p), api().open(p)]);
    setHistoryPath(p); setRevisions(items); setHead(current); setRevision(''); setHistorical(null);
  }); }
  function readRevision(sha: string) { void run(async () => {
    setRevision(sha); setHistorical(null);
    if (sha) setHistorical(await api().open(historyPath, sha));
  }); }
  function loadHistorical() {
    const current = latest.current;
    if (!current || !historical || !window.confirm('Load historical source as an unsaved draft? Save existing edits first.')) return;
    const p = '/github-models/History-' + Date.now() + '.scad';
    current.mutate(s => {
      s.params.sources = [...s.params.sources, {path:p, content:historical.content}];
      s.params.activePath=p; s.params.vars={}; s.output=undefined; s.export=undefined; s.preview=undefined; s.error=undefined; s.lastCheckerRun=undefined; s.parameterSet=undefined;
    });
    setRemote(null); setEditorPath(p); setBaseline(''); setPath(''); setMessage(''); setVisible(false);
    void current.processSource();
  }
  function restoreRevision() { void run(async () => {
    if (!historical || !head || !revision || !window.confirm('Restore this revision in GitHub as a new commit? The editor will remain unchanged.')) return;
    const file = await api().save(historyPath, historical.content, 'Restore revision ' + revision.slice(0,7), head.sha);
    setHead(file); setRevisions(await api().history(historyPath)); setStatus('Restored as a new commit. Reopen the model to edit the restored version.');
  }); }
  const [path, setPath] = useState('');
  const [folders, setFolders] = useState<string[]>([]);
  const [folder, setFolder] = useState('');
  const [expanded, setExpanded] = useState<string[]>(['']);
  const parent = (p: string) => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
  const basename = (p: string) => p.split('/').pop() || '';
  const targetPath = () => (folder ? folder + '/' : '') + path.trim().replace(/(?:\.scad)?$/, '.scad');
  function chooseFolder(p: string) { setFolder(p); setSelected(''); }
  function tree(p: string): React.ReactNode {
    return <div style={{paddingLeft:p ? 14 : 0}}>
      {folders.filter(f => parent(f) === p).map(f => <div key={f}>
        <button type="button" disabled={busy} onClick={() => {chooseFolder(f); setExpanded(old => old.includes(f) ? old.filter(x => x !== f) : [...old,f]);}} style={{display:'block', padding:'7px', border:0, background:folder===f?'#e5e7eb':'transparent', textAlign:'left', width:'100%'}}>{expanded.includes(f)?'▾':'▸'} 📁 {basename(f)}</button>
        {expanded.includes(f) && tree(f)}
      </div>)}
      {files.filter(f => parent(f) === p).map(f => <button key={f} type="button" disabled={busy} onClick={() => {setSelected(f); setFolder(p);}} style={{display:'block', padding:'7px', border:0, background:selected===f?'#dbeafe':'transparent', textAlign:'left', width:'100%'}}>📄 {basename(f)}</button>)}
    </div>;
  }
  const [message, setMessage] = useState('');
  const [remote, setRemote] = useState<RemoteModel | null>(null);
  const [editorPath, setEditorPath] = useState('');
  const [baseline, setBaseline] = useState('');
  const bound = !!remote && model?.state.params.activePath === editorPath;
  const dirty = bound && model?.source !== baseline;
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setStatus('');
    try { await fn(); } catch (e) { setStatus(e instanceof Error ? e.message : 'Operation failed.'); }
    finally { lock.current = false; setBusy(false); }
  }
  function api() { if (!client.current) throw new Error('Connect first.'); return client.current; }
  async function refresh() { const [f,d] = await Promise.all([api().list(),api().folders()]); setFiles(f); setFolders(d); }
  function connect() { void run(async () => {
    const token = password.current?.value ?? '';
    if (password.current) password.current.value = '';
    const next = new GitHubModels(token);
    try { await next.connect(); const [list, dirs] = await Promise.all([next.list(), next.folders()]); setFolders(dirs); client.current = next; setConnected(true); setFiles(list); setStatus('Connected to private model repository.'); }
    catch (e) { next.disconnect(); throw e; }
  }); }
  function disconnect() {
    client.current?.disconnect(); client.current = null;
    setConnected(false); setHistoryPath(''); setRevisions([]); setHistorical(null); setHead(null); setFiles([]); setSelected(''); setRemote(null); setStatus('Disconnected. Editor content retained.');
  }
  function newModel() {
    const current = latest.current;
    if (!current || !window.confirm('Create a blank model? Save any unsaved work first.')) return;
    const localPath = '/github-models/Untitled-' + Date.now() + '.scad';
    current.mutate(s => {
      s.params.sources = [...s.params.sources, {path: localPath, content: '// New CockpitCAD model\n'.replace(/\\n/g, '\n')}];
      s.params.activePath = localPath; s.params.vars = {};
      s.output = undefined; s.export = undefined; s.preview = undefined; s.error = undefined; s.lastCheckerRun = undefined; s.parameterSet = undefined; s.is2D = undefined;
    });
    setRemote(null); setEditorPath(localPath); setBaseline(''); setPath(''); setMessage(''); setStatus('New model. Use Save As to name it.'); setVisible(false);
  }
  function open() { void run(async () => {
    const before = latest.current;
    if (!before || !selected) return;
    const oldPath = before.state.params.activePath, oldSource = before.source;
    if (!window.confirm('Open the selected model? This replaces the active editor content. Save or download any unsaved work first.')) return;
    const file = await api().open(selected);
    const current = latest.current;
    if (!current || current.state.params.activePath !== oldPath || current.source !== oldSource) throw new Error('Editor changed while opening. Try again.');
    const localPath = '/github-models/' + file.path;
    current.mutate(s => {
      s.params.sources = [...s.params.sources.filter(src => src.path !== localPath), {path: localPath, content: file.content}];
      s.params.activePath = localPath; s.params.vars = {};
      s.output = undefined; s.export = undefined; s.preview = undefined; s.error = undefined; s.lastCheckerRun = undefined; s.parameterSet = undefined;
    });
    void current.processSource();
    setRemote(file); setEditorPath(localPath); setBaseline(file.content); setPath(basename(file.path)); setFolder(parent(file.path)); setMessage(''); setStatus('Opened ' + file.path); setVisible(false);
  }); }
  function save(asNew: boolean) { void run(async () => {
    const current = latest.current;
    if (!current || !current.state.params.activePath.endsWith('.scad')) throw new Error('Select a SCAD source file.');
    if (!asNew && (!remote || current.state.params.activePath !== editorPath)) throw new Error('Open a repository model first or use Save As.');
    const localPath = current.state.params.activePath, source = current.source;
    const target = asNew ? targetPath() : remote!.path;
    if (asNew && /[\\/]/.test(path)) throw new Error('Enter a filename only; select its folder above.');
    if (!asNew && source === baseline) { setStatus('No source changes to save.'); return; }
    const file = await api().save(target, source, message, asNew ? undefined : remote!.sha);
    const after = latest.current;
    const privatePath = '/github-models/' + file.path;
    if (after && after.state.params.activePath === localPath && after.source === source && localPath !== privatePath) {
      after.mutate(s => {
        s.params.sources = [...s.params.sources.filter(src => src.path !== localPath && src.path !== privatePath), {path: privatePath, content: source}];
        s.params.activePath = privatePath;
      });
      setEditorPath(privatePath);
    } else { setEditorPath(localPath); }
    setRemote(file); setBaseline(source); setPath(basename(file.path)); setFolder(parent(file.path)); setMessage(''); setStatus('Saved ' + file.path);
    try { await refresh(); } catch { setStatus('Saved successfully; model list refresh failed.'); }
  }); }
  if (!model) return null;
  return <>
    <div style={{display:'flex', justifyContent:'center', alignItems:'center', gap:8, padding:'4px', flexWrap:'wrap'}}>
      <Button label="GitHub Models" icon="pi pi-github" size="small" onClick={() => setVisible(true)} />
      <span style={{fontSize:12}}>{connected ? (bound ? remote!.path + (dirty ? ' • Unsaved changes' : ' • Saved') : 'Connected') : 'Disconnected'}</span>
    </div>
    <Dialog header="CockpitCAD — GitHub Models" visible={visible} modal closable={!busy} onHide={() => {if (!busy) setVisible(false);}} style={{width:'min(94vw, 540px)'}}>
      <div style={{display:'flex', flexDirection:'column', gap:12}}>
      {!connected ? <>
        <label htmlFor="github-token">Fine-grained GitHub access token (model repository only)</label>
        <input id="github-token" ref={password} type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} className="p-inputtext" />
        <Button label="Connect" disabled={busy} onClick={connect} />
      </> : <>
        <label>Repository models</label>
        <div style={{border:'1px solid #ccc', borderRadius:6, maxHeight:'28vh', overflow:'auto', padding:6}}>
          <button type="button" disabled={busy} onClick={() => chooseFolder('')} style={{padding:7, border:0, background:folder===''?'#e5e7eb':'transparent'}}>📁 Repository root</button>
          {tree('')}
        </div>
        <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
          <Button label="New Model" icon="pi pi-plus" disabled={busy} onClick={newModel}/>
          <Button label="Open" disabled={busy || !selected} onClick={open}/>
          <Button label="History" disabled={busy || (!selected && !remote)} onClick={showHistory}/>
          <Button label="Refresh list" disabled={busy} onClick={() => void run(refresh)}/>
        </div>
        {historyPath && <div style={{border:'1px solid #ccc',padding:10,borderRadius:6,display:'flex',flexDirection:'column',gap:8}}>
          <strong>Revision history — {historyPath}</strong>
          <small>Latest 50 commits</small>
          <select aria-label="Revision" className="p-inputtext" disabled={busy} value={revision} onChange={e=>readRevision(e.target.value)}>
            <option value="">Select revision</option>{revisions.map(r=><option key={r.sha} value={r.sha}>{new Date(r.date).toLocaleString()} — {r.message} ({r.sha.slice(0,7)})</option>)}
          </select>
          {historical && head && <>
            <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
              {[['Historical source',historical.content],['Current source',head.content]].map(([label,code])=><div key={label} style={{flex:'1 1 180px',minWidth:0}}><small>{label}</small><pre style={{maxHeight:160,overflow:'auto',fontSize:11,whiteSpace:'pre-wrap'}}>{code}</pre></div>)}
            </div>
            <Button label="Open as draft" disabled={busy} onClick={loadHistorical}/>
            <Button label="Restore as new revision" disabled={busy || historical.content===head.content} onClick={restoreRevision}/>
          </>}
          <Button label="Close history" disabled={busy} onClick={()=>{setHistoryPath('');setHistorical(null);setHead(null);}}/>
        </div>}
        <label htmlFor="github-folder">Destination folder</label>
        <select id="github-folder" value={folder} onChange={e => setFolder(e.target.value)} disabled={busy} className="p-inputtext">
          <option value="">Repository root</option>{folders.map(f => <option key={f} value={f}>{f}</option>)}
        </select>
        <label htmlFor="github-path">Model filename (.scad)</label>
        <input id="github-path" value={path} onChange={e => setPath(e.target.value)} disabled={busy} className="p-inputtext" placeholder="Faceplate.scad"/>
        <label htmlFor="github-message">Revision description</label>
        <input id="github-message" value={message} onChange={e => setMessage(e.target.value)} disabled={busy} className="p-inputtext"/>
        <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
          <Button label="Save" disabled={busy || !bound || !dirty || !message.trim()} onClick={() => save(false)}/>
          <Button label="Save As" disabled={busy || !path.trim() || !message.trim()} onClick={() => save(true)}/>
          <Button label="Disconnect" disabled={busy} onClick={disconnect}/>
        </div>
        <small>Only the active SCAD source is saved. Customizer overrides and dependent files are not included. Repository models are excluded from share URLs. Save before closing or reloading.</small>
      </>}
      <div role="status" aria-live="polite">{busy ? 'Working…' : status}</div>
      </div>
    </Dialog>
  </>;
}
