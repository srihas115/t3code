import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { create } from "zustand";
import { isThreadPoppedOut } from "./threadPopoutStore";

export const layouts = [
  { columns: [1, 1], rows: ["ab"] },
  { columns: [2, 1], rows: ["ab"] },
  { columns: [1, 1, 1], rows: ["abc"] },
  { columns: [1, 1], rows: ["ab", "ac"] },
  { columns: [1, 1], rows: ["ab", "cd"] },
  { columns: [1, 2, 1], rows: ["abc"] },
  { columns: [1], rows: ["a", "b"] },
  { columns: [1, 1], rows: ["ab", "cb"] },
] as const;
export type Layout = (typeof layouts)[number];
export function slots(layout: Layout) {
  return [...new Set(layout.rows.join(""))].sort();
}
export function grid(layout: Layout, ratio?: number) {
  return {
    gridTemplateAreas: layout.rows.map((row) => '"' + [...row].join(" ") + '"').join(" "),
    gridTemplateColumns:
      ratio === undefined
        ? layout.columns.map((n) => n + "fr").join(" ")
        : ratio + "fr " + (100 - ratio) + "fr",
    gridTemplateRows: "repeat(" + layout.rows.length + ", minmax(0,1fr))",
  };
}

type Split = { layout: Layout; primary: string; others: Record<string, ScopedThreadRef> };
export const useSplitChat = create<{ split: Split | null }>(() => ({ split: null }));
export function openSplit(ref: ScopedThreadRef) {
  useSplitChat.setState({ split: { layout: layouts[0], primary: "a", others: { b: ref } } });
}
export function closeSplit() {
  useSplitChat.setState({ split: null });
}

type Point = { x: number; y: number };
export const useSnapDrag = create<{ open: boolean; target: string | null; dragging: boolean }>(
  () => ({ open: false, target: null, dragging: false }),
);
export function endSnapDrag() {
  if (useSnapDrag.getState().dragging)
    useSnapDrag.setState({ open: false, target: null, dragging: false });
}
function hit(point: Point) {
  return (
    document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>("[data-snap-slot]")?.dataset
      .snapSlot ?? null
  );
}
export function moveSnapDrag(point: Point, ref: ScopedThreadRef) {
  const host = document.querySelector<HTMLElement>("[data-chat-snap]");
  if (!host || isThreadPoppedOut(ref)) return endSnapDrag();
  const rect = host.getBoundingClientRect();
  if (point.x < rect.left || point.x > rect.right || rect.width < 360) return endSnapDrag();
  const prev = useSnapDrag.getState();
  const open = point.y - rect.top <= (prev.open ? 112 : 38);
  const target = hit(point);
  if (!prev.dragging || prev.open !== open || prev.target !== target)
    useSnapDrag.setState({ dragging: true, open, target });
}
export function dropSnapDrag(point: Point, refs: readonly ScopedThreadRef[]) {
  if (!useSnapDrag.getState().dragging || refs.length !== 1) return false;
  const target = hit(point);
  const active = document.querySelector<HTMLElement>("[data-chat-snap]")?.dataset.chatSnap;
  const ref = refs[0];
  if (!target || !active || !ref || isThreadPoppedOut(ref)) return false;
  const [index, slot] = target.split(":");
  const layout = layouts[Number(index)];
  if (!layout || !slot) return false;
  const previous = useSplitChat.getState().split;
  const keys = slots(layout);
  const dragged = scopedThreadKey(ref);
  const primary =
    dragged === active
      ? slot
      : previous && previous.primary !== slot && keys.includes(previous.primary)
        ? previous.primary
        : slot === "a"
          ? "b"
          : "a";
  const others: Record<string, ScopedThreadRef> = {};
  if (dragged !== active) others[slot] = ref;
  const free = keys.filter((key) => key !== primary && key !== slot);
  for (const [key, thread] of Object.entries(previous?.others ?? {})) {
    if ([active, dragged].includes(scopedThreadKey(thread))) continue;
    const next = free.includes(key) ? key : free[0];
    if (!next) break;
    others[next] = thread;
    free.splice(free.indexOf(next), 1);
  }
  useSplitChat.setState({ split: { layout, primary, others } });
  return true;
}
