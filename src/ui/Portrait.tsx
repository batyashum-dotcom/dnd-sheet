import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { CLASS_GLYPH, cropRect, encodePortrait, initials, panCenter, portraitHue } from './portraitImage';

/** Портрет или инициалы со значком класса. С onClick — кнопка (открыть загрузку). */
export function Portrait({ name, src, classKey, size = 64, onClick, label }: {
  name: string; src?: string; classKey?: string; size?: number; onClick?: () => void; label?: string;
}) {
  const hue = portraitHue(name || '?');
  const inner = src
    ? <img src={src} alt="" width={size} height={size} />
    : (
      <span className="portrait-initials" style={{ background: `hsl(${hue} 45% 32%)`, fontSize: size * 0.38 }}>
        {initials(name)}
        {classKey && CLASS_GLYPH[classKey] && <span className="portrait-glyph" style={{ fontSize: size * 0.26 }}>{CLASS_GLYPH[classKey]}</span>}
      </span>
    );
  const style = { width: size, height: size };
  return onClick
    ? <button type="button" className="portrait" style={style} onClick={onClick} aria-label={label} title={label}>{inner}</button>
    : <span className="portrait" style={style} aria-hidden>{inner}</span>;
}

const VIEW = 280;

/**
 * Загрузка портрета: выбрать файл → сдвинуть и увеличить квадрат → сохранить.
 * Сжатие до ≤ 200 КБ, всё на устройстве; картинка никуда не отправляется.
 */
export function PortraitEditor({ current, name, onSave, onClose }: {
  current?: string; name: string; onSave: (url: string | undefined) => void; onClose: () => void;
}) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [zoom, setZoom] = useState(1);
  const [center, setCenter] = useState({ cx: 0.5, cy: 0.5 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => () => img?.close(), [img]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!img || !ctx) return;
    const r = cropRect(img.width, img.height, zoom, center.cx, center.cy);
    ctx.clearRect(0, 0, VIEW, VIEW);
    ctx.drawImage(img, r.sx, r.sy, r.side, r.side, 0, 0, VIEW, VIEW);
  }, [img, zoom, center]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) return setError(t('portrait.notImage'));
    try {
      const bmp = await createImageBitmap(file);
      setImg(bmp);
      setZoom(1);
      setCenter({ cx: 0.5, cy: 0.5 });
    } catch {
      setError(t('portrait.cantRead'));
    }
  };

  const onDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    drag.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drag.current || !img) return;
    const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y;
    drag.current = { x: e.clientX, y: e.clientY };
    const viewPx = e.currentTarget.getBoundingClientRect().width || VIEW;
    setCenter((c) => panCenter(img.width, img.height, zoom, c.cx, c.cy, dx, dy, viewPx));
  };

  const save = async () => {
    if (!img) return;
    setBusy(true);
    try {
      onSave(await encodePortrait(img, cropRect(img.width, img.height, zoom, center.cx, center.cy)));
      onClose();
    } catch {
      setError(t('portrait.cantRead'));
      setBusy(false);
    }
  };

  return (
    <section className="frame levelup portrait-editor" aria-labelledby="portrait-title">
      <div className="section-head">
        <h2 id="portrait-title">{t('portrait.title')}</h2>
        <button className="link" onClick={onClose} aria-label={t('undo.dismiss')}>×</button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />

      {img ? (
        <div className="crop">
          <canvas ref={canvasRef} width={VIEW} height={VIEW} className="crop-view"
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { drag.current = null; }}
            onPointerCancel={() => { drag.current = null; }} aria-label={t('portrait.dragHint')} />
          <label className="field">
            <span>{t('portrait.zoom')}</span>
            <input type="range" min={1} max={4} step={0.01} value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))} />
          </label>
          <p className="muted small">{t('portrait.dragHint')}</p>
        </div>
      ) : (
        <div className="row wrap portrait-current">
          <Portrait name={name} src={current} size={96} />
          <p className="muted small grow">{t('portrait.hint')}</p>
        </div>
      )}
      {error && <p className="warn small" role="alert">{error}</p>}

      <div className="row wrap">
        {img && <button className="primary" disabled={busy} onClick={() => void save()}>{t('portrait.save')}</button>}
        <button className={img ? '' : 'primary'} onClick={() => fileRef.current?.click()}>
          {img ? t('portrait.another') : t('portrait.choose')}
        </button>
        {current && !img && (
          <button onClick={() => { onSave(undefined); onClose(); }}>{t('portrait.remove')}</button>
        )}
        <button onClick={onClose}>{t('list.cancel')}</button>
      </div>
    </section>
  );
}
