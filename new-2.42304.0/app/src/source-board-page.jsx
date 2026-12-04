import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Check, ChevronDown, ChevronRight, CircleAlert, Copy, Image as ImageIcon, Link, MessageCircle, X } from "lucide-react";
import { SourceSettingsButton } from "./source-settings-button.jsx";
import { Button } from "./arc/button/button";
import SegmentedControl from "./arc/segmented-control/segmented-control";
import { CAPTURE_PROJECTS, relativeLabel } from "./board-view-model.mjs";
import { LINE_FILTERS, buildBoardLevels, filterLines, findLine } from "./board-levels-model.mjs";
import { sessionRoleLabel } from "./board-work-item-model.mjs";
import { plainText } from "./board-text-model.mjs";
import { codexThreadHref } from "./board-open-model.mjs";
import {
  ContextMap, FallbackChain, LineMonitor, SOURCE_LABELS, StateChip, StateGlyph, ToolCallGroup,
} from "./agent-state-components.jsx";
import "./source-board-page.css";
import "./arc-tokens.css";
import "./source-board-v2.css";
import "./board-levels.css";

const CAPTURE_MODES = [
  { id: "note", label: "一句话" },
  { id: "link", label: "一个链接" },
  { id: "image", label: "一张图" },
];

const defaultLoad = async () => ({ ok: false, error: "看板只在 Electron 桌面版里读真数据。" });

function dateLabel(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "long" });
}

function timeLabel(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function readImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(new Error("图片没读好，请重新选。"));
    reader.readAsDataURL(file);
  });
}

function CaptureBar({ config, onCapture, onOpenLink }) {
  const [mode, setMode] = useState("note");
  const [destination, setDestination] = useState("inspiration");
  const [projectId, setProjectId] = useState("");
  const [value, setValue] = useState("");
  const [image, setImage] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const chooseImage = async (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setNotice({ ok: false, status: "error", text: "一次只收一张图片。" }); return; }
    if (file.size > 16 * 1024 * 1024) { setNotice({ ok: false, status: "error", text: "图片不能超过 16 MB。" }); return; }
    try {
      const data = await readImageFile(file);
      setImage({ name: file.name, type: file.type, data });
      setMode("image");
      setDestination("inspiration");
      setNotice(null);
    } catch (error) {
      setNotice({ ok: false, status: "error", text: error.message });
    }
  };
  const submit = async (event) => {
    event.preventDefault();
    if (destination === "issue" && !projectId) { setNotice({ ok: false, status: "error", text: "先选项目。" }); return; }
    if (destination === "issue" && mode === "image") { setNotice({ ok: false, status: "error", text: "Issue 去处只收一句话或链接。" }); return; }
    if (mode === "image" && !image) { setNotice({ ok: false, status: "error", text: "先拖一张图片进来。" }); return; }
    if (mode !== "image" && !value.trim()) { setNotice({ ok: false, status: "error", text: "先写点什么。" }); return; }
    setBusy(true);
    setNotice(null);
    try {
      const result = await onCapture?.({ destination, mode, projectId, text: value, image });
      if (!result?.ok) throw new Error(result?.error || "投放入口没接上。");
      setNotice({ ok: true, status: result.status || "created", text: result.message || `已开 Issue · ${result.repo}`, href: result.url });
      setValue("");
      setImage(null);
      inputRef.current?.focus();
    } catch (error) {
      setNotice({ ok: false, status: "offline", text: error?.message || "投放没成功，内容还在。" });
    } finally {
      setBusy(false);
    }
  };
  const modes = destination === "issue" ? CAPTURE_MODES.filter((entry) => entry.id !== "image") : CAPTURE_MODES;
  const canSubmit = mode === "image" ? !!image : !!value.trim() && (destination === "inspiration" || !!projectId);
  return <section className="psb-capture psl-capture" aria-label="往看板丢一件事" data-dragging={dragging || undefined}
    onDragOver={(event) => { if ([...event.dataTransfer.types].includes("Files")) { event.preventDefault(); setDragging(true); } }}
    onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
    onDrop={(event) => {
      event.preventDefault();
      setDragging(false);
      const files = [...event.dataTransfer.files];
      if (files.length > 1) { setNotice({ ok: false, status: "error", text: "一次只收一张图片。" }); return; }
      void chooseImage(files[0]);
    }}>
    <div className="psb-capture-head">
      <span className="psb-eyebrow">丢东西进来</span>
      <div className="psb-capture-modes">
        <SegmentedControl label="丢进来的类型" value={mode} options={modes.map((entry) => ({ value: entry.id, label: entry.label }))}
          onValueChange={(next) => { setMode(next); if (next !== "image") setImage(null); setNotice(null); inputRef.current?.focus(); }} />
      </div>
    </div>
    <form className="psb-capture-form" onSubmit={submit}>
      {mode === "image" ? <ImageIcon size={18} className="psb-capture-icon" /> : mode === "link" ? <Link size={18} className="psb-capture-icon" /> : <MessageCircle size={18} className="psb-capture-icon" />}
      <select className="psb-capture-destination" value={destination} aria-label="去处"
        onChange={(event) => {
          const next = event.target.value;
          setDestination(next);
          if (next === "issue" && mode === "image") { setMode("note"); setImage(null); }
          setNotice(null);
        }}>
        <option value="inspiration">灵感池</option>
        <option value="issue">GitHub Issue</option>
      </select>
      {destination === "issue" && <select className="psb-capture-project" value={projectId} aria-label="选项目"
        onChange={(event) => { setProjectId(event.target.value); setNotice(null); }}>
        <option value="">先选项目</option>
        {CAPTURE_PROJECTS.map((project) => <option key={project.id} value={project.id} disabled={!project.repo}>
          {project.name}{project.repo ? "" : "（没有仓库）"}
        </option>)}
      </select>}
      {mode === "image" ? <label className="psb-capture-dropzone">
        <ImageIcon size={16} />
        <span>{image ? image.name : "拖一张图到这里，或点一下选图"}</span>
        <input type="file" accept="image/*" onChange={(event) => { void chooseImage(event.target.files?.[0]); event.target.value = ""; }} />
      </label> : <input ref={inputRef} value={value} onChange={(event) => { setValue(event.target.value); setNotice(null); }}
        aria-label={mode === "link" ? "链接" : "一句话"} placeholder={mode === "link" ? "粘贴链接…" : "写一句想法…"} />}
      {image && <button type="button" className="psb-capture-remove" aria-label="去掉图片" onClick={() => { setImage(null); setNotice(null); }}><X size={13} /></button>}
      <Button variant={canSubmit ? "primary" : "secondary"} size="sm" type="submit" loading={busy} disabled={!canSubmit || busy}>
        {destination === "issue" ? "写 Issue" : "放进灵感池"}
      </Button>
    </form>
    <div className="psb-capture-foot" aria-live="polite">
      <span>{config?.hint}</span>
      {notice && <span className="psb-capture-notice" data-ok={notice.ok || undefined} data-status={notice.status}>
        {notice.ok ? <Check size={14} /> : <CircleAlert size={14} />}
        {notice.text}
        {notice.href && <button type="button" className="psb-issue-link" onClick={() => onOpenLink?.(notice.href)}>打开 Issue</button>}
      </span>}
    </div>
  </section>;
}

/* ---------- shared chrome ---------- */

function Crumbs({ trail, onGo }) {
  return <nav className="psl-crumbs" aria-label="看板层级">
    {trail.map((entry, index) => {
      const last = index === trail.length - 1;
      return <React.Fragment key={entry.id}>
        {index > 0 && <ChevronRight size={10} className="psl-crumb-sep" />}
        {last ? <span aria-current="page">{entry.label}</span>
          : <button type="button" onClick={() => onGo(entry.view)}>{entry.label}</button>}
      </React.Fragment>;
    })}
  </nav>;
}

function Stat({ value, label, tone }) {
  return <span className="psl-stat" data-tone={value ? tone : undefined} data-zero={value ? undefined : true}>
    <b>{value}</b><em>{label}</em>
  </span>;
}

/* ---------- level 1: 今天的局面 ---------- */

function Report({ report, sources }) {
  const down = sources.filter((source) => source.status !== "connected");
  return <section className="psl-report" aria-label="今天的汇报">
    <div className="psl-report-head">
      <span className="psb-eyebrow">汇报</span>
      <h2>{report.headline}</h2>
    </div>
    {report.briefDateLabel && <p className="psl-report-stamp">{report.briefDateLabel}</p>}
    {report.briefNotice && <p className="psl-report-notice" data-tone={report.briefTone}>{report.briefNotice}</p>}
    {report.sections?.length ? <div className="psl-brief-sections">
      {report.sections.map((section) => <section key={section.key} className="psl-brief-section" data-section={section.key}>
        <h3>{section.title}<span>{section.lines.length}</span></h3>
        {section.lines.length ? <ul>{section.lines.map((line, index) => <li key={`${line.text}:${index}`}>
          <StateGlyph state={line.state} size={13} /><span>{line.text}</span>
        </li>)}</ul> : <p>没有</p>}
      </section>)}
    </div> : <dl className="psl-report-lines">
      {report.lines.map((line) => <div key={line.key} data-key={line.key}>
        <dt>{line.label}</dt><dd>{line.text}</dd>
      </div>)}
    </dl>}
    <p className="psl-report-sources" data-quiet={down.length || undefined}>
      {down.length ? `${down.map((source) => source.label).join("、")} 没连上；其余按连上的算。` : `${sources.length} 个来源都连上了：${sources.map((source) => source.label).join(" · ")}`}
    </p>
  </section>;
}

function ProjectCard({ project, now, onOpen }) {
  const { counts } = project;
  return <button type="button" className="psl-card psl-project-card" data-status={project.status} onClick={onOpen}
    aria-label={`${project.name}：工作项在跑 ${counts.running}，要你定 ${counts.decide}，卡住 ${counts.stuck}；会话 ${counts.sessions}`}>
    <span className="psl-card-top">
      <StateGlyph state={project.status} />
      <span className="psl-card-name">{project.name}</span>
      {project.note && <span className="psl-card-note">{project.note}</span>}
      <ArrowRight size={13} className="psl-card-go" />
    </span>
    <span className="psl-stats">
      <Stat value={counts.running} label="在跑" tone="running" />
      <Stat value={counts.decide} label="要你定" tone="decide" />
      <Stat value={counts.stuck} label="卡住" tone="stuck" />
    </span>
    <span className="psl-card-last">{project.last?.text || "还没有动静。"}</span>
    <span className="psl-card-meta">
      {project.last && <span>{project.last.line}</span>}
      <span>工作项 {counts.lines} · 会话 {counts.sessions}</span>
      {project.last && <span>{relativeLabel(project.last.at, now)}</span>}
    </span>
  </button>;
}

function TodayLevel({ snapshot, levels, capture, onOpenLink, onGo, refresh, refreshing, sidebarCollapsed, onExpandSidebar }) {
  return <>
    <header className="psb-masthead psl-masthead">
      <div className="psb-masthead-top">
        <span className="psb-kicker">总管 <i /> Personal super agent</span>
        <span className="psb-mode-pill">只读</span>
      </div>
      <div className="psb-masthead-main">
        <div>
          <h1>今天的局面</h1>
          <p className="psb-date">{dateLabel(snapshot.generatedAt)} · {timeLabel(snapshot.generatedAt)} 更新</p>
        </div>
        <div className="psb-masthead-actions">
          {sidebarCollapsed && <SourceSettingsButton variant="ghost" icon="Sidebar" size="sm" onClick={onExpandSidebar}>显示边栏</SourceSettingsButton>}
          <SourceSettingsButton variant="ghost" icon="ArrowClockwise" size="sm" busy={refreshing} onClick={refresh}>刷新</SourceSettingsButton>
        </div>
      </div>
    </header>
    <div className="psl-today-top">
      <Report report={levels.report} sources={snapshot.sources ?? []} />
      <CaptureBar config={snapshot.capture} onCapture={capture} onOpenLink={onOpenLink} />
    </div>
    <section className="psl-section" aria-labelledby="psl-projects-title">
      <header className="psl-section-head">
        <h2 id="psl-projects-title">项目</h2>
        <span>{levels.projects.length} 个 · 点开看每条线</span>
      </header>
      {levels.projects.length === 0 ? <p className="psl-empty">最近 7 天没有任何线。</p>
        : <div className="psl-grid psl-grid-projects">
          {levels.projects.map((project) => <ProjectCard key={project.id} project={project} now={levels.now}
            onOpen={() => onGo({ level: "project", projectId: project.id })} />)}
        </div>}
    </section>
  </>;
}

/* ---------- level 2: 项目页 ---------- */

function LineProgress({ progress }) {
  if (!progress || progress.kind === "state") return null;
  return <span className="psl-progress" data-kind={progress.kind}>
    {progress.ratio != null && <span className="psl-progress-bar" aria-hidden="true"><i style={{ width: `${Math.round(progress.ratio * 100)}%` }} /></span>}
    <em>{progress.label}</em>
  </span>;
}

function LineCard({ line, now, onOpen }) {
  const sessionRoles = line.sessionCount > 1 ? sessionRoleLabel(line.sessions) : "";
  return <button type="button" className="psl-card psl-line-card" data-state={line.state} data-past={line.past || undefined} onClick={onOpen}>
    <span className="psl-card-top">
      <StateGlyph state={line.state} />
      <span className="psl-card-name">{line.name}</span>
      <StateChip state={line.state} />
    </span>
    <LineProgress progress={line.progress} />
    <span className="psl-card-last">{line.summary}</span>
    <span className="psl-card-meta">
      <span>{SOURCE_LABELS[line.source] ?? line.source}</span>
      {sessionRoles && <span>{sessionRoles}</span>}
      <span>{relativeLabel(line.at, now)}</span>
    </span>
  </button>;
}

function ProjectLevel({ project, now, onGo, sidebarCollapsed, onExpandSidebar, loadNotes, leaveNote }) {
  const [filter, setFilter] = useState("all");
  const [pastOpen, setPastOpen] = useState(false);
  const [notes, setNotes] = useState([]);
  const [noteText, setNoteText] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteNotice, setNoteNotice] = useState("");
  const loadNotesRef = useRef(loadNotes);
  loadNotesRef.current = loadNotes;
  const lines = useMemo(() => filterLines(project.lines, filter), [project.lines, filter]);
  const { counts } = project;
  useEffect(() => {
    let live = true;
    setNotes([]);
    setNoteNotice("");
    Promise.resolve(loadNotesRef.current?.(project.id)).then((rows) => {
      if (live && Array.isArray(rows)) setNotes(rows);
    }, () => {});
    return () => { live = false; };
  }, [project.id]);
  const submitNote = async (event) => {
    event.preventDefault();
    const value = noteText.trim();
    if (!value || noteBusy) return;
    setNoteBusy(true);
    setNoteNotice("");
    try {
      const result = await leaveNote?.({ projectId: project.id, projectName: project.name, text: value });
      if (!result?.ok) throw new Error(result?.error || "没留上，再试一次。");
      if (result.note) setNotes((previous) => [result.note, ...previous]);
      setNoteText("");
      setNoteNotice(result.message || "已留给总管。");
    } catch (error) {
      setNoteNotice(error?.message || "没留上，再试一次。");
    } finally {
      setNoteBusy(false);
    }
  };
  return <>
    <header className="psl-head">
      <Crumbs trail={[{ id: "today", label: "今天的局面", view: { level: "today" } }, { id: project.id, label: project.name }]} onGo={onGo} />
      <div className="psl-head-main">
        <div>
          <h1>{project.name}</h1>
          <p className="psl-head-sub">{[project.note, project.repo].filter(Boolean).join(" · ") || "没有登记仓库"} · 统计口径：工作项为主 · 会话 {counts.sessions}</p>
        </div>
        <span className="psl-head-side">
          {sidebarCollapsed && <SourceSettingsButton variant="ghost" icon="Sidebar" size="sm" onClick={onExpandSidebar}>显示边栏</SourceSettingsButton>}
          <span className="psl-stats psl-stats-head">
            <Stat value={counts.running} label="在跑" tone="running" />
            <Stat value={counts.decide} label="要你定" tone="decide" />
            <Stat value={counts.stuck} label="卡住" tone="stuck" />
            <Stat value={counts.done} label="收口" tone="done" />
          </span>
        </span>
      </div>
    </header>
    <section className="psl-note" aria-label="给这个项目的总管留句话">
      <form className="psl-note-form" onSubmit={submitNote}>
        <label className="psl-note-label" htmlFor={`psl-note-${project.id}`}>给这个项目的总管留句话</label>
        <div className="psl-note-row">
          <input id={`psl-note-${project.id}`} value={noteText} disabled={noteBusy}
            onChange={(event) => { setNoteText(event.target.value); setNoteNotice(""); }}
            placeholder="一句话，总管会看到…" />
          <Button variant="secondary" size="sm" type="submit" loading={noteBusy}
            disabled={!noteText.trim() || noteBusy}>留给总管</Button>
        </div>
      </form>
      {noteNotice && <p className="psl-note-notice" role="status">{noteNotice}</p>}
      {notes.length > 0 && <ul className="psl-note-list" aria-label="刚留的话">
        {notes.slice(0, 5).map((note) => <li key={note.id}>
          <span>{note.text}</span><time>{relativeLabel(note.at, now)}</time>
        </li>)}
      </ul>}
    </section>
    <section className="psl-section" aria-labelledby="psl-lines-title">
      <header className="psl-section-head">
        <h2 id="psl-lines-title">每条线</h2>
        <span>工作项 {lines.length} / {counts.lines} · 会话 {counts.sessions} · 最近 7 天</span>
        <SegmentedControl label="按状态筛选" value={filter} onValueChange={setFilter}
          options={LINE_FILTERS.map((entry) => ({ value: entry.id, label: entry.label }))} />
      </header>
      {lines.length === 0 ? <p className="psl-empty">{filter === "attention" ? "这个项目现在没有要你处理的。" : "这个筛选下没有线。"}</p>
        : <div className="psl-grid psl-grid-lines">
          {lines.map((line) => <LineCard key={line.key} line={line} now={now}
            onOpen={() => onGo({ level: "line", projectId: project.id, lineKey: line.key })} />)}
        </div>}
      {project.past.length > 0 && <div className="psl-past">
        <button type="button" className="psl-past-toggle" aria-expanded={pastOpen} onClick={() => setPastOpen(!pastOpen)}>
          {pastOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
          已过去 {project.past.length} 条<em>长时间没有新事件，或是测试、试点记录</em>
        </button>
        {pastOpen && <div className="psl-grid psl-grid-lines">
          {project.past.map((line) => <LineCard key={line.key} line={line} now={now}
            onOpen={() => onGo({ level: "line", projectId: project.id, lineKey: line.key })} />)}
        </div>}
      </div>}
    </section>
  </>;
}

/* ---------- level 3: 线详情 ---------- */

function LineLevel({ project, line, now, onGo, onOpenLink, sidebarCollapsed, onExpandSidebar }) {
  const [copied, setCopied] = useState(false);
  const [openError, setOpenError] = useState("");
  const report = useMemo(() => plainText(line.displayReport || line.report || line.detail).replace(/\n/g, " "),
    [line.displayReport, line.report, line.detail]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(line.threadId); setCopied(true); window.setTimeout(() => setCopied(false), 1400); } catch { /* clipboard blocked */ }
  };
  const codexHref = codexThreadHref(line.threadId, line.source);
  const openCodex = async () => {
    setOpenError("");
    try { await onOpenLink?.(codexHref); }
    catch { setOpenError("没打开 Codex。确认它装在这台 Mac 上，再试一次。"); }
  };
  const bare = !line.tools?.length && !line.context && !line.models?.segments?.length;
  return <>
    <header className="psl-head psl-head-line">
      <Crumbs trail={[
        { id: "today", label: "今天的局面", view: { level: "today" } },
        { id: project.id, label: project.name, view: { level: "project", projectId: project.id } },
        { id: line.key, label: line.name },
      ]} onGo={onGo} />
      <div className="psl-head-main">
        <div>
          <h1>{line.name}</h1>
          <p className="psl-head-sub">
            <StateChip state={line.state} />
            <span>{SOURCE_LABELS[line.source] ?? line.source}</span>
            <span>{project.name}</span>
            <span>{relativeLabel(line.at, now)}</span>
            {line.pastReason && <span>{line.pastReason}</span>}
          </p>
        </div>
        <span className="psl-head-actions">
          {sidebarCollapsed && <button type="button" onClick={onExpandSidebar}>显示边栏</button>}
          {codexHref && <button type="button" className="psl-open-line"
            data-href={codexHref} title="在 Codex 中打开这条线"
            onClick={openCodex}>
            <ArrowUpRight size={12} />打开这条线
          </button>}
          {line.threadId && <button type="button" onClick={copy}><Copy size={12} />{copied ? "已复制" : "复制线程 ID"}</button>}
          {line.href && <button type="button" onClick={() => onOpenLink?.(line.href)}><ArrowUpRight size={12} />打开原页面</button>}
        </span>
      </div>
      {openError && <p className="psl-open-error" role="status">{openError}</p>}
    </header>

    <section className="psl-detail" aria-label="单线监视">
      <LineMonitor line={line} now={now} />
      {report && report !== line.summary && <p className="psl-detail-report"><span>最后一条汇报</span>{report}</p>}
    </section>

    {bare ? <section className="psl-detail">
      <p className="psa-muted">{SOURCE_LABELS[line.source] ?? line.source} 这条线只留状态：没有工具调用、上下文和模型记录。</p>
    </section> : <>
      <section className="psl-detail" aria-label="工具调用">
        <h2 className="psl-detail-title">工具调用</h2>
        <ToolCallGroup tools={line.tools} source={line.source} />
      </section>
      <section className="psl-detail psl-detail-pair">
        <div><h2 className="psl-detail-title">上下文地图</h2><ContextMap context={line.context} /></div>
        <div><h2 className="psl-detail-title">模型回退链</h2><FallbackChain models={line.models} /></div>
      </section>
    </>}
    <p className="psl-detail-foot"><span>{codexHref ? "只读 · 需要批准或重试时，用「打开这条线」回 Codex 会话" : "只读 · 批准、重试要回真实会话（左侧列表或 ⌘K）"}</span></p>
  </>;
}

function Missing({ onGo, label }) {
  return <div className="psb-state">
    <span className="psb-eyebrow">不在了</span>
    <h1>{label}</h1>
    <p>最新一次读数里没有它了，可能已经归档。</p>
    <div className="psb-state-actions">
      <SourceSettingsButton variant="secondary" icon="ArrowLeft" onClick={() => onGo({ level: "today" })}>回到今天的局面</SourceSettingsButton>
    </div>
  </div>;
}

/* ---------- loading / error ---------- */

function LoadingState() {
  return <div className="psb-state" aria-busy="true">
    <span className="psb-eyebrow">总管</span>
    <h1>正在把今天的局面摊开</h1>
    <p>读 superagent 实例、T3 线程和 Codex 会话。</p>
    <div className="psb-skeleton" aria-hidden="true"><span /><span /><span /></div>
  </div>;
}

function ErrorState({ error, onRetry }) {
  return <div className="psb-state psb-error" role="alert">
    <span className="psb-eyebrow">读不出来</span>
    <h1>看板没拿到数据</h1>
    <p>{error || "聚合器没有回话。"} 三个来源里只要有一个没回，就不假装其它两个是全貌。</p>
    <div className="psb-state-actions">
      <SourceSettingsButton variant="secondary" icon="ArrowClockwise" onClick={onRetry}>再读一次</SourceSettingsButton>
    </div>
  </div>;
}

export function SourceBoardPage({ load, capture, onOpenLink, sidebarCollapsed = false, onExpandSidebar, loadNotes, leaveNote }) {
  const [state, setState] = useState({ status: "loading" });
  const [view, setView] = useState({ level: "today" });
  const pageRef = useRef(null);
  const loadRef = useRef(load);
  loadRef.current = load;

  const refresh = useCallback(async ({ force = false } = {}) => {
    setState((previous) => previous.status === "ready" ? { ...previous, refreshing: true } : { status: "loading" });
    try {
      const result = await (loadRef.current ?? defaultLoad)({ force });
      if (!result?.ok || !result.snapshot) throw new Error(result?.error || "聚合器没有回话。");
      setState({ status: "ready", snapshot: result.snapshot, refreshing: false });
    } catch (error) {
      setState({ status: "error", error: error?.message || "聚合器没有回话。" });
    }
  }, []);

  const go = useCallback((next) => {
    setView(next);
    pageRef.current?.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    const previous = document.title;
    document.title = "总看板 — OpenClaude Desktop";
    return () => { document.title = previous; };
  }, []);

  // Esc goes up one level.
  useEffect(() => {
    if (view.level === "today") return undefined;
    const onKey = (event) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.target?.closest?.("input, textarea, select, [contenteditable]")) return;
      go(view.level === "line" ? { level: "project", projectId: view.projectId } : { level: "today" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, go]);

  const levels = useMemo(() => (state.status === "ready" ? buildBoardLevels(state.snapshot) : null), [state.status, state.snapshot]);

  if (state.status === "loading") return <section className="psb-page psb-page-state" aria-label="总看板"><LoadingState /></section>;
  if (state.status === "error") return <section className="psb-page psb-page-state" aria-label="总看板">
    <ErrorState error={state.error} onRetry={() => refresh({ force: true })} />
  </section>;

  const { snapshot } = state;
  let body;
  if (view.level === "project" || view.level === "line") {
    const { project, line } = findLine(levels, view.projectId, view.lineKey);
    if (!project) body = <Missing onGo={go} label="这个项目最近 7 天没有线了" />;
    else if (view.level === "project") body = <ProjectLevel key={project.id} project={project} now={levels.now} onGo={go}
      sidebarCollapsed={sidebarCollapsed} onExpandSidebar={onExpandSidebar} loadNotes={loadNotes} leaveNote={leaveNote} />;
    else if (!line) body = <Missing onGo={go} label="这条线不在最新数据里了" />;
    else body = <LineLevel key={line.key} project={project} line={line} now={levels.now} onGo={go} onOpenLink={onOpenLink}
      sidebarCollapsed={sidebarCollapsed} onExpandSidebar={onExpandSidebar} />;
  } else {
    body = <TodayLevel snapshot={snapshot} levels={levels} capture={capture} onOpenLink={onOpenLink} onGo={go}
      sidebarCollapsed={sidebarCollapsed} onExpandSidebar={onExpandSidebar}
      refresh={() => refresh({ force: true })} refreshing={state.refreshing} />;
  }
  const levelKey = view.level === "today" ? "today" : view.level === "project" ? `p:${view.projectId}` : `l:${view.lineKey}`;
  return <section ref={pageRef} className="psb-page psl-page" aria-label="总看板" data-level={view.level} data-refreshing={state.refreshing || undefined}>
    <div className="psl-level" key={levelKey}>{body}</div>
    <footer className="psb-origin psl-origin">
      <span>只读来源：Codex ~/.codex/sessions · superagent 127.0.0.1:3082 · T3 127.0.0.1:3773</span>
    </footer>
  </section>;
}
