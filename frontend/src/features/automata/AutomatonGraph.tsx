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
  initial: boolean;
  accepting: boolean;
  active: boolean;
  accepted: boolean; // backend said ACCEPTED and this is an accepting state that was reached
  loops?: string;
}

function StateNode({ data }: NodeProps<StateNodeData>) {
  const tone = data.active
    ? data.accepting && data.accepted
      ? "border-emerald-400 bg-emerald-400/25 shadow-[0_0_0_4px_rgba(52,211,153,0.25)]"
      : "border-accent bg-accent/20 shadow-[0_0_0_4px_rgba(34,211,238,0.25)]"
    : "border-slate-500 bg-ink-700";
  return (
    <div className="relative">
      {data.initial && (
        <div className="absolute -left-9 top-1/2 -translate-y-1/2 text-base text-accent" title="Initial state">
          ➜
        </div>
      )}
      <div
        className={cx(
          "flex h-14 w-14 items-center justify-center rounded-full border-2 px-1 text-center font-mono text-[11px] text-slate-100 transition-all duration-300",
          tone,
          data.accepting && "outline outline-2 outline-offset-2 outline-emerald-400/70"
        )}
        title={data.accepting ? "Accepting state" : undefined}
      >
        {data.label}
      </div>
      {data.loops && (
        <div className="absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] text-slate-400">
          ↻ {data.loops}
        </div>
      )}
      <Handle type="target" position={Position.Left} id="lt" className="!opacity-0" />
      <Handle type="source" position={Position.Right} id="rs" className="!opacity-0" />
      <Handle type="source" position={Position.Bottom} id="bs" className="!opacity-0" />
      <Handle type="target" position={Position.Top} id="tt" className="!opacity-0" />
    </div>
  );
}

const nodeTypes = { state: StateNode };

function short(symbols: string[]) {
  const uniq = Array.from(new Set(symbols));
  return uniq.length > 4 ? `${uniq.slice(0, 3).join(",")} +${uniq.length - 3}` : uniq.join(",");
}

export default function AutomatonGraph({
  definition,
  currentState,
  activeTransition,
  visited,
  accepted,
  onlyTrace,
}: {
  definition: AutomatonDefinition;
  currentState: string | null;
  activeTransition: { from: string; to: string } | null;
  visited: Set<string>; // keys "from->to" already followed
  accepted: boolean;
  onlyTrace: boolean;
}) {
  const { nodes, edges } = useMemo(() => {
    const idx = new Map(definition.states.map((s, i) => [s.id, i]));
    const cols = Math.max(1, Math.min(definition.states.length, 7));

    const loops = new Map<string, string[]>();
    const grouped = new Map<string, { from: string; to: string; symbols: string[] }>();
    for (const t of definition.transitions) {
      if (t.from === t.to) {
        loops.set(t.from, [...(loops.get(t.from) ?? []), t.symbol]);
        continue;
      }
      const key = `${t.from}->${t.to}`;
      const g = grouped.get(key) ?? { from: t.from, to: t.to, symbols: [] };
      g.symbols.push(t.symbol);
      grouped.set(key, g);
    }

    const nodes: Node<StateNodeData>[] = definition.states.map((s, i) => ({
      id: s.id,
      type: "state",
      position: { x: (i % cols) * 150, y: Math.floor(i / cols) * 170 },
      draggable: true,
      data: {
        label: s.label ?? s.id,
        initial: s.id === definition.initial_state,
        accepting: definition.accepting_states.includes(s.id),
        active: s.id === currentState,
        accepted,
        loops: loops.has(s.id) ? short(loops.get(s.id)!) : undefined,
      },
    }));

    const edges: Edge[] = [];
    grouped.forEach((g, key) => {
      const isActive = !!activeTransition && activeTransition.from === g.from && activeTransition.to === g.to;
      const wasVisited = visited.has(key);
      if (onlyTrace && !isActive && !wasVisited) return;
      const forward = (idx.get(g.to) ?? 0) > (idx.get(g.from) ?? 0);
      const color = isActive ? "#22d3ee" : wasVisited ? "#0e7490" : "#475569";
      edges.push({
        id: key,
        source: g.from,
        target: g.to,
        sourceHandle: forward ? "rs" : "bs",
        targetHandle: forward ? "lt" : "tt",
        label: short(g.symbols),
        animated: isActive,
        markerEnd: { type: MarkerType.ArrowClosed, color },
        style: { stroke: color, strokeWidth: isActive ? 2.5 : 1.5 },
        labelStyle: { fill: isActive ? "#67e8f9" : "#94a3b8", fontSize: 11, fontFamily: "JetBrains Mono, monospace" },
        labelBgStyle: { fill: "#0d1424" },
        labelBgPadding: [4, 2],
      });
    });

    return { nodes, edges };
  }, [definition, currentState, activeTransition, visited, accepted, onlyTrace]);

  return (
    <div className="h-[440px] w-full rounded border border-ink-600 bg-ink-900">
      <ReactFlow
        key={definition.pattern_id}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.3 }}
        nodesConnectable={false}
        elementsSelectable={false}
        minZoom={0.3}
      >
        <Background color="#22304d" gap={20} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
