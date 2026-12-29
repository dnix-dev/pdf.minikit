"use client";

import { useEffect, useRef, useState } from "react";
import { pdfInset } from "@/lib/margins";
import { clearThumb, lightThumb } from "@/lib/thumbs";
import PageText from "./PageText";
import { pictureViewport } from "@/lib/stamps";
import { guidesFor } from "@/lib/snap";
import Guides from "./Guides";
import ResizeHandles from "./ResizeHandles";
import { drawnFlip, tiltFit } from "@/lib/picture-edit";
import Stamp from "./Stamp";
import useDragResize from "./useDragResize";
import { drawImage, MAX_SIDE } from "@/lib/image";

/** Draws a page `width` CSS pixels wide, sharp for the screen's pixel density. */
function draw(file, meta, rotation, width, height) {
  const density = window.devicePixelRatio || 1;
  const limit = Math.min(MAX_SIDE, Math.ceil(Math.max(width, height) * density));
  if (file.kind === "image") {
    const image = drawImage(file.file, rotation, limit);
    return { done: image, cancel: () => {} };
  }
  const turned = (meta.page.rotate + rotation) % 360;
  const natural = meta.page.getViewport({ scale: 1, rotation: turned });
  const scale = limit / Math.max(natural.width, natural.height);
  const viewport = meta.page.getViewport({ scale, rotation: turned });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const task = meta.page.render({ canvas, viewport });
  return { done: task.promise.then(() => canvas), cancel: () => task.cancel() };
}

const release = (canvas) => {
  if (canvas) canvas.width = canvas.height = 0;
};

/** One image or PDF page where it sits on the output page. */
function PreviewItem({ page, file, meta, box, cell, area, fitted, free, near, chosen, onChoose, movable, unlocked, editing, onUnlock, onPlace, onStamps, onTransferStamp, onMovePicture, onRemovePicture, marks, selectedStamp, onSelectStamp }) {
  const holder = useRef(null);
  const [state, setState] = useState("loading");
  // On a touch screen a picture moves only once it has been tapped, so that a swipe over it still scrolls.
  const touchMoving = unlocked === page.id;
  const { width, height } = box;
  // An image stays inside its cell, which is the whole page when it has one to itself.
  const guides = guidesFor(cell, area);
  const { shown, hit, bind } = useDragResize({
    box,
    bounds: cell,
    guides,
    free,
    enabled: (event) => movable && (event.pointerType !== "touch" || touchMoving),
    onStart: () => onChoose(page.id),
    onEnd: (end, event) => {
      // Let go over another page's thumbnail in the list: the picture goes onto that page.
      const thumb = onMovePicture && clearThumb(event);
      if (thumb && thumb.dataset.thumb !== page.id) return onMovePicture(page.id, thumb.dataset.thumb);
      // Saved as fractions of the cell, so it holds at any zoom and page size.
      onPlace(page.id, {
        cx: (end.left - cell.left + end.width / 2) / cell.width,
        cy: (end.top - cell.top + end.height / 2) / cell.height,
        // Measured against the fitted size, so an earlier, larger setting cannot linger.
        scale: end.width / fitted.width,
        stretch: end.height / end.width / (fitted.height / fitted.width),
      });
    },
  });
  // While the picture is dragged, the thumbnail under the pointer lights up, and a copy of it follows the pointer.
  const [pictureSrc, setPictureSrc] = useState(null);
  useEffect(() => {
    if (file.kind !== "image" || file.blank || !onMovePicture) return;
    const url = URL.createObjectURL(file.file);
    setPictureSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file, onMovePicture]);
  const dragBind = () => {
    const own = bind();
    return {
      ...own,
      onPointerMove: (event) => {
        if (onMovePicture && event.buttons && pictureSrc) {
          // The picture as it sits in its box, turned the way the page has it.
          const turned = page.rotation % 180 !== 0;
          lightThumb(event, { src: pictureSrc, width: turned ? shown.height : shown.width, height: turned ? shown.width : shown.height, angle: page.rotation + (page.tilt ?? 0) });
        }
        own.onPointerMove(event);
      },
    };
  };

  // A PDF page's own margin, measured once an image has been added to it.
  const [inset, setInset] = useState([0, 0]);
  const stamped = file.kind === "pdf" && Boolean(page.stamps?.length);
  useEffect(() => {
    let cancelled = false;
    if (stamped) pdfInset(file, page).then((found) => !cancelled && setInset(found));
    return () => {
      cancelled = true;
    };
  }, [stamped, file, page.index, page.rotation]);

  useEffect(() => {
    if (!near) {
      // Frees the memory of pages that were scrolled away.
      release(holder.current.firstChild);
      holder.current.replaceChildren();
      setState("loading");
      return;
    }
    let cancelled = false;
    let drawing;
    async function render() {
      drawing = draw(file, meta, page.rotation, width, height);
      const canvas = await drawing.done;
      if (cancelled) return release(canvas);
      // The old canvas stays up until now, so zooming and rotating do not flash.
      canvas.className = "block size-full";
      const old = holder.current.firstChild;
      holder.current.replaceChildren(canvas);
      release(old);
      setState("ready");
    }
    render().catch(() => !cancelled && setState("failed"));
    return () => {
      cancelled = true;
      drawing?.cancel();
    };
  }, [near, file, meta, page.rotation, width, height]);

  // Search results are stored in PDF coordinates, so they follow rotation and zoom.
  let highlights = [];
  if (marks.length > 0) {
    const viewport = meta.page.getViewport({ scale: 1, rotation: (meta.page.rotate + page.rotation) % 360 });
    highlights = marks.flatMap(({ boxes, active, key }) =>
      boxes.map((rect, i) => {
        const [x1, y1] = viewport.convertToViewportPoint(rect[0], rect[1]);
        const [x2, y2] = viewport.convertToViewportPoint(rect[2], rect[3]);
        return {
          key: `${key}-${i}`,
          active,
          style: {
            left: `${(Math.min(x1, x2) / viewport.width) * 100}%`,
            top: `${(Math.min(y1, y2) / viewport.height) * 100}%`,
            width: `${(Math.abs(x2 - x1) / viewport.width) * 100}%`,
            height: `${(Math.abs(y2 - y1) / viewport.height) * 100}%`,
          },
        };
      }),
    );
  }

  const image = file.kind === "image";
  // The picture's own flip and tilt go on what was drawn; its box and dots stay upright.
  const [flipAcross, flipDown] = drawnFlip(page);
  const fit = tiltFit(width, height, page.tilt);
  const own = image && (page.tilt || flipAcross < 0 || flipDown < 0) ? { transform: `rotate(${page.tilt ?? 0}deg) scale(${fit * flipAcross}, ${fit * flipDown})` } : undefined;
  // A white page left by a moved picture has nothing to grab or resize.
  const grabbable = image && !file.blank;
  const stamps = page.stamps ?? [];
  // Added images are drawn in screen pixels, so they need the page's size at this zoom.
  // A picture's added images are on the page, not the picture: they are drawn by the sheet.
  let viewport;
  if (!image && stamps.length > 0 && meta.page) {
    const rotation = (meta.page.rotate + page.rotation) % 360;
    const natural = meta.page.getViewport({ scale: 1, rotation });
    viewport = meta.page.getViewport({ scale: width / natural.width, rotation });
  }
  const frame = chosen ? "outline-2 outline-[color:var(--on-page)]" : "outline-1 outline-[#8d879d]";
  const pdfStamp = (stamp) => (
    <Stamp
      key={stamp.id}
      stamp={stamp}
      viewport={viewport}
      movable={movable}
      free={free}
      inset={inset}
      selected={selectedStamp === stamp.id}
      editing={editing}
      onSelect={onSelectStamp}
      onChange={(next) => onStamps(page.id, page.stamps.map((other) => (other.id === next.id ? next : other)))}
      onRemove={() => onStamps(page.id, page.stamps.filter((other) => other.id !== stamp.id))}
      onTransfer={onTransferStamp && ((toId) => onTransferStamp(page.id, stamp, toId))}
    />
  );

  return (
    <>
      {hit && <Guides guides={guides} hit={hit} bounds={cell} />}
      <div
        data-item={page.id}
        className={`absolute ${grabbable && movable ? "group cursor-move select-none" : ""} ${grabbable && touchMoving ? "touch-none" : ""}`}
        style={shown}
        {...(grabbable ? dragBind() : {})}
        // A click is a tap: a swipe that scrolls ends without one.
        onClick={grabbable && movable ? () => onUnlock(page.id) : undefined}
      >
        {/* Added images marked behind sit under the page, which is blended over them so that its white lets them show. */}
        {!image && stamps.filter((stamp) => stamp.behind).map(pdfStamp)}
        <div ref={holder} style={own} className={`size-full ${!image && stamps.some((stamp) => stamp.behind) ? "pointer-events-none mix-blend-multiply" : ""}`} />
        {grabbable && movable && <ResizeHandles
            bind={bind}
            touch={touchMoving}
            frame={frame}
            removeLabel={`Remove ${file.name}`}
            // With the tools open, their Remove button does this, and the corner keeps its dot.
            onRemove={!editing && onRemovePicture && !file.blank ? () => onRemovePicture(page.id) : undefined}
          />}
        {!image && stamps.filter((stamp) => !stamp.behind).map(pdfStamp)}
        {highlights.map((mark) => (
          <span
            key={mark.key}
            data-mark={mark.active ? "active" : "match"}
            className={`absolute mix-blend-multiply ${mark.active ? "bg-[#f2b73d]" : "bg-[#eee3b8]"}`}
            style={mark.style}
          />
        ))}
        {state !== "ready" && (
          <span className="absolute inset-0 flex items-center justify-center text-sm text-[#565163]">
            {state === "failed" ? "No preview" : "Loading…"}
          </span>
        )}
      </div>
    </>
  );
}

const CORNERS = [
  "-left-3 -top-3 border-l border-t",
  "-right-3 -top-3 border-r border-t",
  "-bottom-3 -left-3 border-b border-l",
  "-bottom-3 -right-3 border-b border-r",
];

/** One output page of the scrolling preview. Its content is only drawn while near the visible area. */
export default function PreviewSheet({ id, label, frame, points, writtenOnPages, pageNumber, pageTotal, items, fileOf, chosen, scroller, marks, cropMarks = true, ...rest }) {
  const element = useRef(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: scroller.current,
      rootMargin: "100% 0px",
    });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [scroller]);

  const pictureStamps = (behind) =>
    items.flatMap(({ page }) =>
      fileOf(page).kind === "image"
        ? (page.stamps ?? [])
            .filter((stamp) => Boolean(stamp.behind) === behind)
            .map((stamp) => (
              <Stamp
                key={stamp.id}
                stamp={stamp}
                viewport={pictureViewport(frame.width, frame.height)}
                movable={rest.movable}
                free={rest.free}
                inset={[0, 0]}
                selected={rest.selectedStamp === stamp.id}
                editing={rest.editing}
                onSelect={rest.onSelectStamp}
                onChange={(next) => rest.onStamps(page.id, page.stamps.map((other) => (other.id === next.id ? next : other)))}
                onRemove={() => rest.onStamps(page.id, page.stamps.filter((other) => other.id !== stamp.id))}
                onTransfer={rest.onTransferStamp && ((toId) => rest.onTransferStamp(page.id, stamp, toId))}
              />
            ))
        : [],
    );

  return (
    <div ref={element} data-page={id} role="group" aria-label={label} className="relative shrink-0 rounded-sm bg-white shadow-sheet" style={frame}>
      {/* Crop marks round the corners, as on the home page's drop sheet. */}
      {cropMarks && CORNERS.map((corner) => (
        <span key={corner} aria-hidden="true" className={`pointer-events-none absolute size-5 border-line ${corner}`} />
      ))}
      {pictureStamps(true)}
      {items.map((item) => (
        <PreviewItem
          key={item.page.id}
          {...item}
          {...rest}
          file={fileOf(item.page)}
          near={near}
          chosen={chosen === item.page.id}
          marks={marks}
        />
      ))}
      {pictureStamps(false)}
      {near && writtenOnPages && <PageText points={points} at={{ number: pageNumber, total: pageTotal }} settings={writtenOnPages} />}
    </div>
  );
}
