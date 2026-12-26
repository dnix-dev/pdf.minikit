/** Dotted margin and centre lines, shown while an image is dragged. The caught ones stand out. */
export default function Guides({ guides, hit, bounds }) {
  const line = (axis, at, key) => {
    const caught = hit[axis] === at;
    const style =
      axis === "x"
        ? { left: at, top: bounds.top, height: bounds.height }
        : { top: at, left: bounds.left, width: bounds.width };
    const shape = axis === "x" ? "w-0 border-l" : "h-0 border-t";
    const look = caught ? "border-rose-600 border-dashed" : "border-[color:var(--on-page)] border-dotted";
    return <span key={key} data-guide={caught ? "caught" : axis} className={`pointer-events-none absolute z-20 ${shape} ${look}`} style={style} />;
  };

  return ["x", "y"].flatMap((axis) =>
    [...new Set([...guides[axis].edges, guides[axis].center])].map((at) => line(axis, at, `${axis}${at}`)),
  );
}
