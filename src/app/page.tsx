"use client";

import { useEffect, useRef, useState } from 'react';
import {
  AudioLines, BookOpen, Box, ChevronDown, Clock3, ExternalLink, Eye, Focus, Github, GraduationCap,
  Layers3, Minus, Mouse, Tags, Pause, Pencil, Play, Plus, RotateCcw, Rotate3D, ScanSearch,
  Square, Timer, Volume2, VolumeX, X,
} from 'lucide-react';
import { Gongs } from '@/lib/repeater/audio';
import { classicWorks, digital, Movement, Repeater, type Phase } from '@/lib/repeater/mechanism';
import { guides, routeIds, routeLabels, type Route } from '@/lib/repeater/iwc/guides';
import { iwcWorks } from '@/lib/repeater/iwc/works';
import { channels } from '@/lib/repeater/snails';
import { iwcParts, parts as classicParts, readerChannel, related, type Part } from '@/lib/repeater/parts';
import type { mount, View } from '@/lib/repeater/viewer';

const iwcSource = 'https://www.iwc.com/ww-en/complications/minute-repeater';
const moduleParts = { ...classicParts, ...iwcParts };
const phaseLabels: Record<Phase, string> = {
  idle: '启动报时', wind: '滑杆上弦', return: '滑杆复位', drop: '探针下落', read: '探针读时', hour: '报时', quarter: '报刻', minute: '报分', lock: '归位',
};
const channelNames = { hour: '时', quarter: '刻', minute: '分' };
const tones = { hour: '低音', quarter: '双音', minute: '高音' };

function snapshot(clock: Movement) {
  const r = clock.repeater;
  const { readContacts, graduation } = r.works;
  const stops = r.rotations ? r.stops : readContacts(clock.cams);
  return {
    digits: digital(clock.seconds),
    touching: channels.map(id => r.touching(id)),
    readings: channels.map(id => graduation(id, stops[id])),
    progress: channels.map(id => r.hits[id] / (id === 'quarter' ? 2 : 1)),
    phase: r.phase, wind: Math.round(r.slide * 100), paused: clock.paused, manual: clock.manual,
  };
}

function Mark() {
  return <svg width="40" height="40" viewBox="0 0 40 40" stroke="currentColor" fill="none" strokeWidth="1.45" aria-hidden>
    <circle cx="20" cy="20" r="17.2"/><circle cx="20" cy="20" r="13.7" strokeDasharray="1.3 5.873" strokeWidth="2.8"/>
    <path d="M11 23v-6m4-3v12m5-16v20m5-16v12m4-9v6" strokeWidth="2" strokeLinecap="round"/>
  </svg>;
}

function Switch({ active, onToggle, label }: { active: boolean; onToggle: () => void; label: string }) {
  return <button type="button" role="switch" aria-label={label} aria-checked={active} onClick={onToggle} className="toggle"><i/></button>;
}

function Inspector({ selected, select, inspect, status, iwc, dial }: {
  dial: boolean;
  iwc: boolean;
  selected: Part | null;
  select: (id: Part | null) => void;
  inspect: () => void;
  status?: ReturnType<typeof snapshot>;
}) {
  const parts = iwc ? moduleParts : classicParts;
  const id = readerChannel(selected,iwc);
  const options = (Object.keys(iwc ? iwcParts : classicParts) as Part[]).filter(key =>
    !iwc || dial || (key !== 'dial' && key !== 'crown'));
  const ready = status?.phase === 'idle';
  const seated = id && status?.touching[channels.indexOf(id)];
  const tipState = seated ? '已接触' : status?.phase === 'drop' ? '下落中'
    : status?.phase === id ? '回程中' : '已抬起';
  return <div className="inspector">
    <div className="picker">
      <select aria-label="选择零件" value={selected ?? ''} onChange={e => select(e.target.value as Part || null)}>
        <option value="">点选模型或选择零件</option>
        {options.map(id => <option key={id} value={id}>{parts[id][0]}</option>)}
      </select>
      <ChevronDown size={16}/>
    </div>
    <div className="probe-info">
      <span className={seated ? 'seated' : ''}>{id ? channelNames[id] + '探针' + tipState : '时、刻、分探针'}</span>
      {ready ? <button onClick={inspect}><ScanSearch size={15}/>定格读时</button>
        : <span>{status?.paused ? '已暂停' : status && phaseLabels[status.phase]}</span>}
    </div>
    {selected && <>
      <p>{parts[selected][2]}</p>
      <div className="linked"><span>关联零件</span>
        {[...related(selected,iwc)].filter(id => id !== selected).map(id =>
          <button key={id} onClick={() => select(id)}>{parts[id][0]}</button>)}
      </div>
    </>}
  </div>;
}

export default function Home() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const guide = useRef<HTMLDialogElement>(null);
  const viewer = useRef<ReturnType<typeof mount> | null>(null);
  const audio = useRef<Gongs | null>(null);
  const [clock] = useState(() => new Movement(classicWorks));
  const [iwc, setIwc] = useState(false);
  const parts = iwc ? moduleParts : classicParts;
  const [status, setStatus] = useState<ReturnType<typeof snapshot>>();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [muted, setMuted] = useState(false);
  const muteState = useRef(false);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [selected, setSelected] = useState<Part | null>(null);
  const [dial, setDial] = useState(false);
  const [transparent, setTransparent] = useState(false);
  const [teaching, setTeaching] = useState(false);
  const [slow, setSlow] = useState(false);
  const [explosion, setExplosion] = useState(0);
  const [view, setView] = useState<View | null>('reset');
  const [route, setRoute] = useState<Route>('overview');
  const [labels, setLabels] = useState(true);
  const [drag, setDrag] = useState<Part | null>(null);

  function inspectLabel(id: Part) {
    clock.teaching = true;
    setTeaching(true);
    select(id);
  }

  function showRoute(next: Route) {
    select(null);
    setRoute(next);
    if (explosion) {
      setExplosion(0);
      viewer.current?.expand(0);
    }
    viewer.current?.showRoute(next,labels);
  }

  function select(id: Part | null) {
    clock.selected = id;
    setSelected(id);
  }

  useEffect(() => {
    let disposed = false, frame = 0, lastUpdate = -1;
    let wasPaused = false;
    const gongs = new Gongs();
    audio.current = gongs;
    let previous = performance.now();
    gongs.mute(muteState.current);
    const restore = () => {
      if (document.hidden) return;
      previous = performance.now();
      if (!clock.manual && !clock.slow && !clock.repeater.busy) clock.sync();
    };
    document.addEventListener('visibilitychange', restore);
    if (!clock.manual) clock.sync();
    function tick(now: number) {
      const dt = Math.max(0, (now - previous) / 1000);
      previous = now;
      const busy = clock.repeater.busy;
      clock.advance(dt, e => gongs.hit(e.tone));
      if (busy && !clock.repeater.busy && !clock.manual && !clock.slow) clock.sync();
      viewer.current?.draw(dt);
      const instant = Math.floor(clock.seconds);
      if ((busy && !clock.paused) || busy !== clock.repeater.busy || instant !== lastUpdate || clock.paused !== wasPaused) {
        wasPaused = clock.paused;
        setStatus(snapshot(clock));
        lastUpdate = instant;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    import('@/lib/repeater/viewer').then(({ mount }) => {
      if (disposed) return;
      viewer.current = mount(canvas.current!, clock, {
        select, unlock: () => gongs.unlock(), changeView: setView, drag: setDrag,
      });
      setReady(true);
    }).catch(e => {
      if (!disposed) { console.error(e); setError(true); }
    });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', restore);
      viewer.current?.dispose();
      viewer.current = null;
      gongs.dispose();
    };
  }, [clock, retry, iwc]);

  const digits = status?.digits || ['--','--','--'];
  const phase = status?.phase ?? 'idle';
  const busy = phase !== 'idle';
  const waiting = iwc && phase === 'quarter' && status?.progress[1] === status?.readings[1];
  const channelIndex = waiting ? -1 : channels.findIndex(id => id === phase);
  const canPause = busy && phase !== 'wind' && phase !== 'return';
  const start = (pauseOnRead = false) => {
    audio.current?.unlock();
    setEditing(false);
    clock.repeater.start(pauseOnRead);
    setStatus(snapshot(clock));
  };
  function stop() {
    clock.repeater.reset();
    clock.paused = false;
    if (!clock.manual && !clock.slow) clock.sync();
    setStatus(snapshot(clock));
  }
  function setTime() {
    if (/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value)) {
      const [h,m,s=0] = value.split(':').map(Number);
      clock.setTime(h * 3600 + m * 60 + s);
      setStatus(snapshot(clock));
      setEditing(false);
    }
  }

  function changeModel(next: boolean) {
    if (next === iwc || clock.repeater.busy) return;
    clock.repeater = new Repeater(next ? iwcWorks : classicWorks);
    clock.explosion = 0;
    clock.transparent = false;
    select(null);
    setDrag(null);
    setExplosion(0);
    setTransparent(false);
    setReady(false);
    setError(false);
    setStatus(snapshot(clock));
    setRoute('overview');
    setLabels(true);
    setIwc(next);
  }
  function toggleDial() {
    if (selected === 'dial' || selected === 'crown') select(null);
    clock.dialVisible = !dial;
    setDial(!dial);
  }
  const dialLabel = dial ? '隐藏表盘' : '显示表盘';
  const eye = iwc ? (dial ? '透视表盘与固定夹板' : '透视固定夹板') : '透明表壳与指针';

  return <main className={iwc ? 'app drawing' : 'app'}>
    <header>
      <div className="brand"><Mark/><h1>三问腕表</h1><span>MINUTE REPEATER</span></div>
      <div className="model-switch" role="group" aria-label="选择机芯">
        <button disabled={busy} aria-pressed={!iwc} onClick={() => changeModel(false)}>传统三问</button>
        <button disabled={busy} aria-pressed={iwc} onClick={() => changeModel(true)}>IWC 三问机构</button>
      </div>
      <nav>
        <button className="guide" onClick={() => guide.current?.showModal()} aria-label="操作指南"><BookOpen size={18}/><span>操作指南</span></button>
        <button className="icon" aria-label={muted ? '打开声音' : '静音'} title={muted ? '打开声音' : '静音'} onClick={() => {
          audio.current?.unlock();
          audio.current?.mute(!muted);
          muteState.current = !muted;
          setMuted(!muted);
        }}>{muted ? <VolumeX/> : <Volume2/>}</button>
        <a className="icon git" aria-label="GitHub 仓库" title="GitHub" href="https://github.com/Cygra/minute-repeater-online" target="_blank" rel="noreferrer"><Github/></a>
      </nav>
    </header>

    <div className="workspace">
      <section className="stage" aria-label="三维机芯">
        <div className="viewport">
          <div className="reticle" aria-hidden><div/></div>
          <canvas ref={canvas} aria-label={iwc ? "IWC 三问机构，拖动旋转，滚轮缩放，向下拨左侧上弦杆" : "拖动旋转机芯，滚轮缩放，向下拨左侧滑杆，转动右侧表冠调时"}/>
          {iwc && <svg className="assembly-labels" width="100%" height="100%" aria-label="机芯结构标注">
            {routeLabels(route).map(({name,id}) =>
              <g key={name}>
                <path/><circle r="3.5"/>
                <text role="button" aria-label={'查看' + name} tabIndex={0}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inspectLabel(id); } }}
                  onClick={() => inspectLabel(id)}>{name}</text>
              </g>)}
          </svg>}
          <svg className="probe-overlay" width="100%" height="100%" aria-hidden="true">
            <path/>
            <circle r="9"/>
          </svg>
          <div className="callout slide-label" hidden><i/><b>报时滑杆</b></div>
          <div className="callout crown-label" hidden><i/><b>调时表冠</b></div>
          {!ready && <div className="loading">{error ? <>
            <span>无法启动 WebGL 2，请检查硬件加速设置</span>
            <button onClick={() => { setError(false); setRetry(v => v + 1); }}>重试</button>
          </> : <><Mark/>正在装配机芯</>}</div>}
          {(drag || teaching || explosion > 0) && <div className="notice">
            {drag === 'slide' ? (status?.wind === 100 ? '松开启动报时' : '向下拨到底 · ' + (status?.wind || 0) + '%')
              : drag === 'crown' ? '调时 · ' + digits.join(':')
              : teaching ? (selected ? parts[selected][0] : '点击任意零件查看传动关系')
              : '爆炸视图 · ' + explosion + '%'}
          </div>}
        </div>
        {iwc && !dial && <div className="diagram-controls">
          <div className="routes" role="group" aria-label="查看传动路径">
            {routeIds.map(id => <button key={id} disabled={!ready} aria-pressed={route === id && !selected}
              onClick={() => showRoute(id)}>{guides[id].title}</button>)}
            <button className="tag-toggle" disabled={!ready} aria-pressed={labels} aria-label={labels ? '隐藏标注' : '显示标注'}
              title={labels ? '隐藏标注' : '显示标注'} onClick={() => {
                setLabels(!labels);
                viewer.current?.showRoute(route,!labels);
                select(null);
              }}><Tags size={16}/></button>
          </div>
          <p>{selected ? parts[selected][2] : guides[route].caption}</p>
        </div>}
        <div className="view-controls">
          {(['front', 'back', 'side'] as const).map((id,i) =>
            <button key={id} aria-pressed={id === view || (iwc && view === 'reset' && id === 'front')} onClick={() => viewer.current?.setView(id)}>{['正面','背面','侧面'][i]}</button>)}
          <em/>
          <button className="icon" title="缩小" aria-label="缩小" onClick={() => viewer.current?.scale(.84)}><Minus/></button>
          <button className="icon" title="放大" aria-label="放大" onClick={() => viewer.current?.scale(1.19)}><Plus/></button>
          <em/>
          {iwc && <button className="dial-toggle" title={dialLabel} aria-label={dialLabel}
            aria-pressed={dial} onClick={toggleDial}>
            <Clock3 size={16}/><span>{dial ? '隐藏' : '显示'}</span>表盘
          </button>}
          <button className="icon" title={eye} aria-label={eye} aria-pressed={transparent} onClick={() => {
            clock.transparent = !transparent; setTransparent(!transparent);
          }}><Eye/></button>
          <button className="icon" title="重置视角" aria-label="重置视角" onClick={() => viewer.current?.setView('reset')}><Focus/></button>
        </div>
        <div className="stage-footer">
          <div className="hint"><Rotate3D size={15}/>拖动旋转 <span/> <Mouse size={14}/>滚轮缩放{iwc && <><span/><AudioLines size={14}/>{dial ? '左侧下拨报时，右侧表冠调时' : '向下拨动左侧上弦杆报时'}</>}</div>
          {iwc && <a className="iwc-source" href={iwcSource} target="_blank" rel="noreferrer">
            IWC 官网原文<ExternalLink size={14} aria-hidden/>
          </a>}
        </div>
      </section>

      <aside aria-label="机芯控制">
        <div className="time-row">
          <span><Clock3/>表盘时间</span>
          {status?.manual || slow ? <button disabled={busy} onClick={() => {
            setSlow(false); clock.slow = false; clock.sync(); setEditing(false);
          }}><RotateCcw size={13}/>同步本地</button> : <span className="live"><i/>本地时间</span>}
        </div>
        {editing ? <form className="edit-time" onSubmit={e => { e.preventDefault(); setTime(); }}>
          <input type="time" step="1" required autoFocus value={value} aria-label="设置时间" onChange={e => setValue(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setEditing(false); }}/>
          <button type="submit">确定</button>
          <button type="button" className="icon" aria-label="取消调时" onClick={() => setEditing(false)}><X/></button>
        </form> : <button className="time" aria-label="手动调时" title="手动调时" disabled={busy} onClick={() => {
          setValue(digits.join(':')); setEditing(true);
        }}>
          {digits[0]}<span>:</span>{digits[1]}<small><span>:</span>{digits[2]}</small><Pencil size={16}/>
        </button>}

        <div className="readings" aria-label="探针读数">
          {channels.map((id, i) => <div key={id} className={phase === id ? 'active' : ''}>
            <div><strong>{status?.readings[i] ?? '–'}</strong>{channelNames[id]}</div>
            <small>{tones[id]}</small>
            <div className="pips">{Array.from({ length: [12,3,14][i] }, (_, j) => <i key={j} className={
              (busy && j < (status?.progress[i] || 0)) ? 'hit' : j < (status?.readings[i] || 0) ? 'filled' : ''
            }/>)}</div>
          </div>)}
        </div>
        <div className="playback">
          {!busy ? <button className="play" onClick={() => start()}><AudioLines size={21}/>启动报时</button> : <>
            <button className="play" disabled={!canPause} aria-label={canPause ? (status?.paused ? '继续报时' : '暂停报时') : undefined}
              onClick={() => { clock.paused = !clock.paused; setStatus(snapshot(clock)); }}>
              {status?.paused ? <Play size={17}/> : canPause ? <Pause size={17}/> : <AudioLines size={20}/>}
              {status?.paused ? '继续报时' : waiting ? '离合切换' : phaseLabels[phase]}
              {phase === 'wind' ? ' ' + status?.wind + '%' : status && channelIndex >= 0 &&
              ' · ' + Math.floor(status.progress[channelIndex]) + ' / ' + status.readings[channelIndex]}
            </button>
            <button className="stop icon" aria-label="停止报时" title="停止报时" onClick={stop}><Square size={17}/></button>
          </>}
        </div>
        <div className="settings">
          <div className="setting"><label htmlFor="explode"><Layers3/>爆炸视图</label><output>{explosion}%</output></div>
          <input className="range" type="range" min={0} max={100} id="explode" value={explosion}
            style={{ '--fill': explosion + '%' } as React.CSSProperties}
            onChange={e => { const amount = Number(e.target.value); setExplosion(amount); viewer.current?.expand(amount/100); }}/>
          <div className="setting"><span><Timer/>慢动作<small>0.1×</small></span>
            <Switch label="慢动作" active={slow} onToggle={() => {
              clock.slow = !slow; setSlow(!slow);
              if (slow && !clock.manual && !busy) clock.sync();
            }}/></div>
          <div className="setting"><span><GraduationCap/>零件教学</span>
            <Switch label="零件教学" active={teaching} onToggle={() => {
              clock.teaching = !teaching; setTeaching(!teaching); select(null);
            }}/></div>
          {teaching && <Inspector iwc={iwc} dial={dial} selected={selected} select={select} status={status} inspect={() => {
            if (!readerChannel(selected,iwc)) select('minuteCam');
            start(true);
          }}/>}
        </div>
      </aside>
    </div>
    <dialog ref={guide} onClick={e => { if (e.target === guide.current) guide.current.close(); }}>
      <div className="help">
        <button className="icon close" aria-label="关闭" onClick={() => guide.current?.close()}><X/></button>
        <h2>操作指南</h2>
        <h3><Rotate3D/>观察机芯</h3>
        <p>拖动旋转，滚轮或双指缩放，按住 Shift 拖动平移。点击眼睛图标透视{iwc ? '表盘和固定夹板' : '表壳和指针'}，拉开爆炸视图从侧面观察各层。开启零件教学后，点击零件，青色标出选中件，金色标出相关传动。选择{iwc ? '计数杆或蜗形轮' : '蜗形轮'}后，虚线标出探针行程。点击「定格读时」可在三根探针贴住台阶时暂停，{iwc ? '绿色' : '白色'}圆圈标出接触点。</p>
        {iwc && <p>选择「读时」「上弦」「报时」「报刻」「报分」或「调速」，只看这一路传动。点标注进入零件教学，点「整机」恢复全图。点击「显示表盘」装上银白色表盘，再点「隐藏表盘」查看机芯。六点位小盘显示秒数。上下拖动右侧表冠可调时。</p>}
        <h3><Clock3/>调时与报时</h3>
        <p>{iwc ? '点击数字时间调时。将左侧的上弦杆向下拨到底再松开，' : '上下拖动右侧表冠，或点击数字时间精确设置。将左侧滑杆向下拨到底再松开，'}也可以按「启动报时」。报时期间调时锁定。慢动作会将整套机芯放慢至 1/10。</p>
        <h3><AudioLines/>听懂三问</h3>
        <p>先数低音报时，再数高低双音报刻，最后数高音报分。比如 3:32 会听到三次低音、两组双音和两次高音。面板显示探针能读到的时、刻和余分。</p>
        <h3><Box/>关于模型</h3>
        {iwc ? <p>参照 <a href={iwcSource} target="_blank" rel="noreferrer">IWC 三问机构图</a>、<a href="https://www.iwc.com/ww-en/journal/the-minute-repeater-turning-time-into-chimes" target="_blank" rel="noreferrer">技术专访</a>和 <a href="https://imakewatches.com/assets/pdfs/Repeater.pdf#page=61" target="_blank" rel="noreferrer">《The Repeater》第五章</a> 重建。六臂轮每 90 分钟逆时针转一圈，时刻共用齿条。报刻区间长度固定，刻数少时会有一段静默。分齿条的十四个拨齿朝内。底板开孔、隐藏齿数、间隙和离合运动为演示估算，声音沿用本站录音。</p> :
        <p>以 <a href="https://imakewatches.com/assets/pdfs/Repeater.pdf#page=37" target="_blank" rel="noreferrer">Richard Watkins《The Repeater》</a> 第三章为主，参考第五章的离合与防误报机构。为便于观察，零件尺寸和位置经过调整，弹簧、擒纵和离合采用简化运动模型。</p>}
      </div>
    </dialog>
  </main>;
}
