import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useGT } from "gt-react";
import { useState, type ReactNode } from "react";
import { MessagesSquareIcon, XIcon } from "lucide-react";
import { observeResize } from "../lib/observeResize";
import { useStableCallback } from "../hooks/useStableCallback";
import { useResizeDrag } from "../hooks/useResizeDrag";
import { mountSplitChat, useThreadPopout, type ThreadPopout } from "../threadPopoutStore";
import {
  closeSplit,
  grid,
  layouts,
  slots,
  useSnapDrag,
  useSplitChat,
  type Layout,
} from "../chatSnap";
import { ThreadPopoutWindow } from "./ThreadPopoutHost";

const MIN_WIDTH = 360;

function columnUnits(layout: Layout) {
  return layout.columns.reduce<number>((sum, n) => sum + n, 0);
}

function fits(layout: Layout, width: number, height: number) {
  return width >= MIN_WIDTH * columnUnits(layout) && height >= 300 * layout.rows.length;
}

function SnapPicker({ width, height }: { width: number; height: number }) {
  const { dragging, open, target } = useSnapDrag();
  if (!dragging || !layouts.some((layout) => fits(layout, width, height))) return null;
  if (!open)
    return (
      <div
        aria-hidden
        className="pointer-events-none absolute top-2 left-1/2 z-[101] h-1.5 w-24 -translate-x-1/2 rounded-full bg-primary/70 shadow-md"
      />
    );
  const [index, slot] = target?.split(":") ?? [];
  const preview = layouts[Number(index)];
  return (
    <>
      {preview && slot ? (
        <div className="pointer-events-none absolute inset-0 z-[98] grid" style={grid(preview)}>
          <div
            style={{ gridArea: slot }}
            className="m-1 rounded-xl border-2 border-primary bg-primary/15"
          />
        </div>
      ) : null}
      <div
        aria-hidden
        className="absolute left-1/2 top-2 z-[101] flex -translate-x-1/2 gap-3 rounded-2xl border bg-popover p-3 shadow-xl motion-safe:transition-opacity motion-safe:duration-150 starting:opacity-0"
      >
        {layouts.map((layout, i) =>
          fits(layout, width, height) ? (
            <div
              key={layout.rows.join() + layout.columns.join()}
              className="grid h-12 w-18 gap-0.5"
              style={grid(layout)}
            >
              {slots(layout).map((key) => {
                const id = i + ":" + key;
                return (
                  <div
                    key={key}
                    data-snap-slot={id}
                    style={{ gridArea: key }}
                    className={
                      target === id
                        ? "rounded-sm border border-primary bg-primary"
                        : "rounded-sm border border-foreground/25 bg-foreground/10"
                    }
                  />
                );
              })}
            </div>
          ) : null,
        )}
      </div>
    </>
  );
}

function SplitFrame({ threadRef }: { threadRef: ScopedThreadRef }) {
  const gt = useGT();
  const dragging = useSnapDrag((s) => s.dragging);
  const [pane, setPane] = useState<ThreadPopout | null>(null);
  const attach = useStableCallback((frame: HTMLIFrameElement | null) => {
    if (frame?.contentWindow) return mountSplitChat(frame.contentWindow, threadRef, setPane);
  });
  return (
    <>
      <iframe
        sandbox="allow-same-origin"
        className={
          dragging ? "pointer-events-none block size-full border-0" : "block size-full border-0"
        }
        ref={attach}
        title={gt`Split view`}
      />
      {pane && <ThreadPopoutWindow popout={pane} onClose={closeSplit} />}
    </>
  );
}

function Pane({ id, threadRef }: { id: string; threadRef: ScopedThreadRef | null }) {
  const detached = useThreadPopout(threadRef);
  const gt = useGT();
  const highlighted = useSnapDrag((s) => s.target === id);
  if (threadRef && !detached)
    return <SplitFrame key={scopedThreadKey(threadRef)} threadRef={threadRef} />;
  return (
    <div
      data-snap-slot={id}
      className={`flex size-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground ${highlighted ? "bg-primary/15 ring-2 ring-inset ring-primary" : ""}`}
    >
      <MessagesSquareIcon className="size-5" />
      {gt`Drag a thread here`}
    </div>
  );
}

export function SplitChat({
  active,
  hidden,
  children,
}: {
  active: ScopedThreadRef | null;
  hidden: boolean;
  children: ReactNode;
}) {
  const gt = useGT();
  const split = useSplitChat((s) => s.split);
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const measure = useStableCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    return observeResize(node, () =>
      setSize({ width: node.clientWidth, height: node.clientHeight }),
    );
  });
  const [preferred, setRatio] = useState<number | null>(null);
  const [last, setLast] = useState(split);
  if (last !== split) {
    setLast(split);
    setRatio(null);
  }
  const layout = split?.layout;
  const visible = active && split && layout && fits(layout, width, height);
  const resizable = layout?.columns.length === 2 && layout.rows.length === 1;
  const min = width ? Math.min(50, (MIN_WIDTH * 100) / width) : 50;
  const initial =
    layout && layout.columns.length > 1 ? (100 * layout.columns[0]) / columnUnits(layout) : 50;
  const ratio = Math.max(min, Math.min(100 - min, preferred ?? initial));
  const drag = useResizeDrag<HTMLDivElement>((event) => {
    if (!width) return null;
    event.currentTarget.focus({ preventScroll: true });
    return {
      width: (width * ratio) / 100,
      edge: "right",
      bounds: { min: MIN_WIDTH, max: width - MIN_WIDTH },
      resize(value) {
        setRatio((value * 100) / width);
        return value;
      },
      finish() {},
    };
  });
  const activeKey = active ? scopedThreadKey(active) : null;
  return (
    <div
      ref={measure}
      data-chat-snap={!hidden && activeKey ? activeKey : undefined}
      className={
        visible
          ? "relative grid h-dvh min-w-0 flex-1 gap-px bg-border"
          : active
            ? "relative flex min-w-0 flex-1"
            : "contents"
      }
      style={visible ? grid(layout, resizable ? ratio : undefined) : undefined}
    >
      <div
        className={visible ? "flex min-h-0 min-w-0 overflow-hidden [&>main]:h-full" : "contents"}
        style={visible ? { gridArea: split.primary } : undefined}
      >
        {children}
      </div>
      {visible ? (
        <>
          {slots(layout).map((slot) => {
            if (slot === split.primary) return null;
            const ref = split.others[slot];
            return (
              <section
                key={ref ? scopedThreadKey(ref) : slot}
                inert={hidden}
                className="min-h-0 min-w-0 bg-background"
                style={{ gridArea: slot }}
              >
                <Pane
                  id={layouts.indexOf(layout) + ":" + slot}
                  threadRef={ref && scopedThreadKey(ref) !== activeKey ? ref : null}
                />
              </section>
            );
          })}
          {resizable ? (
            <div
              {...drag}
              role="separator"
              aria-label={gt`Resize split view`}
              aria-orientation="vertical"
              aria-valuemin={Math.floor(min)}
              aria-valuemax={Math.ceil(100 - min)}
              aria-valuenow={Math.round(ratio)}
              tabIndex={0}
              onDoubleClick={() => setRatio(null)}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  e.preventDefault();
                  setRatio(
                    Math.max(min, Math.min(100 - min, ratio + (e.key === "ArrowLeft" ? -5 : 5))),
                  );
                }
              }}
              style={{ left: ratio + "%" }}
              className="absolute inset-y-0 w-2 -translate-x-1/2 cursor-col-resize touch-none hover:bg-primary/20 focus-visible:bg-primary/20"
            />
          ) : null}
          <button
            type="button"
            aria-label={gt`Close split view`}
            onClick={closeSplit}
            style={{
              left: (resizable ? ratio : initial) + "%",
              top: layout.columns.length === 1 ? "50%" : 24,
            }}
            className="absolute grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border bg-background text-muted-foreground shadow-sm hover:text-foreground"
          >
            <XIcon className="size-3.5" />
          </button>
        </>
      ) : null}
      {active && !hidden ? <SnapPicker width={width} height={height} /> : null}
    </div>
  );
}
