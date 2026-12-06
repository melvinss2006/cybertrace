import { useMemo } from "react";
import ReactFlow, {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  type Edge,
  type Node,
  type NodeProps,
} from "reactflow";
import "reactflow/dist/style.css";
import type { AutomatonDefinition } from "../../types";
import { cx } from "../../components/ui";

interface StateNodeData {
  label: string;
  shortId: string;
  initial: boolean;
  accepting: boolean;
  active: boolean;
  accepted: boolean;
  loops?: string;
}

function StateNode({ data }: NodeProps<StateNodeData>) {
  const ringStyle = data.active
    ? data.accepting && data.accepted
      ? "border-emerald-500 bg-emerald-500/25 text-emerald-700 dark:text-emerald-100 shadow-[0_0_0_6px_rgba(16,185,129,0.28)]"
      : "border-accent bg-accent-tint text-accent shadow-[0_0_0_6px_rgba(139,92,246,0.32)]"
    : "border-border bg-surface text-fg";

  const subLabel = data.label.replace(/^q\d+\s*/, "").replace(/^\((.*)\)$/, "$1");

  return (
    <div className="relative flex flex-col items-center">
      {data.initial && (
        <div
          className="absolute -left-14 top-8 flex -translate-y-1/2 items-center rounded bg-accent-tint px-1.5 py-0.5 font-mono text-xs font-bold text-accent"
          title="Initial state"
        >
          start →
        </div>
      )}

      <div
        className={cx(
          "flex h-16 w-16 items-center justify-center rounded-full border-2 font-mono text-sm font-bold transition-all duration-300",
          ringStyle,
          data.accepting &&
            "ring-2 ring-emerald-500/80 ring-offset-2 ring-offset-[var(--bg-surface)]"
        )}
        title={data.accepting ? `${data.label} (Accepting state)` : data.label}
      >
        {data.shortId}
      </div>

      <div
        className="mt-1.5 max-w-[120px] truncate font-mono text-[11px] font-medium text-fg-secondary"
        title={data.label}
      >
        {subLabel || data.shortId}
      </div>

      {data.loops && (
        <div className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-surface px-2 py-0.5 font-mono text-xs font-semibold text-fg-secondary shadow-sm">
          ↻ {data.loops}
        </div>
      )}

      {/* Directional handles for clean serpentine & multi-branch wiring */}
      <Handle type="target" position={Position.Left} id="lt" className="!opacity-0" />
      <Handle type="source" position={Position.Left} id="ls" className="!opacity-0" />
      <Handle type="target" position={Position.Right} id="rt" className="!opacity-0" />
      <Handle type="source" position={Position.Right} id="rs" className="!opacity-0" />
      <Handle type="target" position={Position.Top} id="tt" className="!opacity-0" />
      <Handle type="source" position={Position.Top} id="ts" className="!opacity-0" />
      <Handle type="target" position={Position.Bottom} id="bt" className="!opacity-0" />
      <Handle type="source" position={Position.Bottom} id="bs" className="!opacity-0" />
    </div>
  );
}

const nodeTypes = { state: StateNode };

function formatSymbol(sym: string): string {
  if (sym === " ") return "␣";
  return sym;
}

function short(symbols: string[]) {
  const uniq = Array.from(new Set(symbols.map(formatSymbol)));
  return uniq.length > 3 ? `${uniq.slice(0, 2).join(",")} +${uniq.length - 2}` : uniq.join(", ");
}

export default function AutomatonGraph({
  definition,
  currentState,
  activeTransition,
  visited,
  accepted,
  onlyTrace,
  showFallbackEdges = false,
}: {
  definition: AutomatonDefinition;
  currentState: string | null;
  activeTransition: { from: string; to: string } | null;
  visited: Set<string>;
  accepted: boolean;
  onlyTrace: boolean;
  showFallbackEdges?: boolean;
}) {
  const { nodes, edges } = useMemo(() => {
    const isNfa = definition.automaton_type === "NFA";
    const total = definition.states.length;
    const cols = isNfa ? total : total > 8 ? 5 : total;
    const spacingX = 185;
    const spacingY = 148;

    // Compute (col, row) positions using a clean serpentine 2-row grid for DFAs > 6 states
    const posMap = new Map<string, { x: number; y: number; row: number; col: number }>();
    definition.states.forEach((s, i) => {
      if (isNfa && s.id !== "q0") {
        const match = s.id.match(/^b(\d+)_(\d+)$/);
        if (match) {
          const branch = Number(match[1]);
          const pos = Number(match[2]);
          const x = (pos + 1) * spacingX;
          const y = branch === 0 ? 24 : 185;
          posMap.set(s.id, { x, y, row: branch, col: pos + 1 });
          return;
        }
      }

      if (!isNfa && total > 5) {
        const row = Math.floor(i / cols);
        const posInRow = i % cols;
        const col = row % 2 === 0 ? posInRow : cols - 1 - posInRow;
        posMap.set(s.id, { x: col * spacingX, y: row * spacingY + 28, row, col });
      } else {
        posMap.set(s.id, { x: i * spacingX, y: 110, row: 0, col: i });
      }
    });

    const loops = new Map<string, string[]>();
    const grouped = new Map<string, { from: string; to: string; symbols: string[] }>();

    for (const t of definition.transitions) {
      const isBackReset = !isNfa && t.to === definition.initial_state && t.from !== t.to;
      const key = `${t.from}->${t.to}`;
      const isActive =
        !!activeTransition && activeTransition.from === t.from && activeTransition.to === t.to;
      const wasVisited = visited.has(key);

      if (isBackReset && !showFallbackEdges && !isActive && !wasVisited) {
        continue;
      }

      if (t.from === t.to) {
        loops.set(t.from, [...(loops.get(t.from) ?? []), t.symbol]);
        continue;
      }

      const g = grouped.get(key) ?? { from: t.from, to: t.to, symbols: [] };
      g.symbols.push(t.symbol);
      grouped.set(key, g);
    }

    const nodes: Node<StateNodeData>[] = definition.states.map((s) => {
      const p = posMap.get(s.id) ?? { x: 0, y: 0 };
      return {
        id: s.id,
        type: "state",
        position: { x: p.x, y: p.y },
        draggable: true,
        data: {
          label: s.label ?? s.id,
          shortId: s.id,
          initial: s.id === definition.initial_state,
          accepting: definition.accepting_states.includes(s.id),
          active: s.id === currentState,
          accepted,
          loops: loops.has(s.id) ? short(loops.get(s.id)!) : undefined,
        },
      };
    });

    const edges: Edge[] = [];
    grouped.forEach((g, key) => {
      const isActive =
        !!activeTransition && activeTransition.from === g.from && activeTransition.to === g.to;
      const wasVisited = visited.has(key);
      if (onlyTrace && !isActive && !wasVisited) return;

      const fromPos = posMap.get(g.from) ?? { x: 0, y: 0, row: 0, col: 0 };
      const toPos = posMap.get(g.to) ?? { x: 0, y: 0, row: 0, col: 0 };

      let sourceHandle = "rs";
      let targetHandle = "lt";
      if (toPos.y > fromPos.y + 30 && Math.abs(toPos.x - fromPos.x) < 40) {
        // Straight down turn (e.g., q6 -> q7)
        sourceHandle = "bs";
        targetHandle = "tt";
      } else if (toPos.y < fromPos.y - 30 && Math.abs(toPos.x - fromPos.x) < 40) {
        sourceHandle = "ts";
        targetHandle = "bt";
      } else if (toPos.x < fromPos.x) {
        // Moving right-to-left on row 2
        sourceHandle = "ls";
        targetHandle = "rt";
      }

      const color = isActive ? "#8b5cf6" : wasVisited ? "#7c3aed" : "#64748b";
      edges.push({
        id: key,
        source: g.from,
        target: g.to,
        sourceHandle,
        targetHandle,
        label: short(g.symbols),
        animated: isActive,
        markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18, color },
        style: { stroke: color, strokeWidth: isActive ? 3.2 : 2 },
        labelStyle: {
          fill: isActive ? "#ffffff" : "var(--text-primary)",
          fontSize: 13,
          fontWeight: 700,
          fontFamily: "JetBrains Mono, monospace",
        },
        labelBgStyle: {
          fill: isActive ? "#8b5cf6" : "var(--bg-elevated)",
          stroke: isActive ? "#8b5cf6" : "var(--border-subtle)",
          strokeWidth: 1,
          fillOpacity: 1,
        },
        labelBgPadding: [8, 4],
        labelBgBorderRadius: 6,
      });
    });

    return { nodes, edges };
  }, [definition, currentState, activeTransition, visited, accepted, onlyTrace, showFallbackEdges]);

  return (
    <div className="h-[460px] w-full rounded-xl border border-border bg-canvas">
      <ReactFlow
        key={`${definition.pattern_id}-${definition.states.length}`}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.14, maxZoom: 1.15 }}
        nodesConnectable={false}
        elementsSelectable={false}
        minZoom={0.45}
        maxZoom={1.8}
      >
        <Background color="var(--border-subtle)" gap={24} size={1} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
