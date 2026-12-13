import { useEffect, useMemo, useRef, useState } from 'react';
import Graph from 'graphology';
import type Sigma from 'sigma';
import { ES_STRINGS } from '../i18n/es';
import type { GraphEdgeData, GraphNodeData } from './graphEngine';

export interface SigmaGraphCanvasProps {
  graph: Graph<GraphNodeData, GraphEdgeData>;
  visibleNodeIds: Set<string>;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  onRenderTiming?: (info: {
    renderer: 'webgl' | 'fallback';
    renderMs: number;
  }) => void;
}

function canCreateWebGL2Context(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

export function SigmaGraphCanvas({
  graph,
  visibleNodeIds,
  selectedNodeId,
  onSelectNode,
  onRenderTiming,
}: SigmaGraphCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sigmaRef = useRef<Sigma<GraphNodeData, GraphEdgeData> | null>(null);
  const [webglAvailable, setWebglAvailable] = useState<boolean>(() =>
    canCreateWebGL2Context(),
  );

  const visibleIdsRef = useRef<Set<string>>(visibleNodeIds);
  visibleIdsRef.current = visibleNodeIds;

  const selectedIdRef = useRef<string | null>(selectedNodeId);
  selectedIdRef.current = selectedNodeId;

  const selectedNeighborsRef = useRef<Set<string>>(new Set());
  selectedNeighborsRef.current = useMemo(() => {
    if (!selectedNodeId || !graph.hasNode(selectedNodeId)) {
      return new Set<string>();
    }
    return new Set<string>([selectedNodeId, ...graph.neighbors(selectedNodeId)]);
  }, [graph, selectedNodeId]);

  const onSelectNodeRef = useRef(onSelectNode);
  onSelectNodeRef.current = onSelectNode;

  const onRenderTimingRef = useRef(onRenderTiming);
  onRenderTimingRef.current = onRenderTiming;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    if (!canCreateWebGL2Context()) {
      setWebglAvailable(false);
      onRenderTimingRef.current?.({ renderer: 'fallback', renderMs: 0 });
      return;
    }

    let cancelled = false;
    let mountedInstance: Sigma<GraphNodeData, GraphEdgeData> | null = null;

    void (async () => {
      const start = performance.now();
      try {
        const { default: SigmaConstructor } = await import('sigma');
        if (cancelled) {
          return;
        }

        const instance = new SigmaConstructor<GraphNodeData, GraphEdgeData>(
          graph,
          container,
          {
            settings: {
              renderEdgeLabels: false,
              labelRenderedSizeThreshold: 8,
              allowInvalidContainer: true,
            },
            nodeReducer: (nodeKey, data) => {
              const isVisible = visibleIdsRef.current.has(nodeKey);
              if (!isVisible) {
                return {
                  ...data,
                  visibility: 'hidden',
                };
              }

              const selected = selectedIdRef.current;
              if (!selected) {
                return data;
              }

              if (nodeKey === selected) {
                return {
                  ...data,
                  highlighted: true,
                  labelVisibility: 'visible',
                  size: data.size + 3,
                  zIndex: 2,
                };
              }

              if (selectedNeighborsRef.current.has(nodeKey)) {
                return {
                  ...data,
                  labelVisibility: 'visible',
                  zIndex: 1,
                };
              }

              return {
                ...data,
                color: '#cbd5e1',
              };
            },
            edgeReducer: (_edgeKey, data, _attrs, _state, _graphState, g) => {
              const [source, target] = g.extremities(_edgeKey);
              if (
                !visibleIdsRef.current.has(source) ||
                !visibleIdsRef.current.has(target)
              ) {
                return {
                  ...data,
                  visibility: 'hidden',
                };
              }

              const selected = selectedIdRef.current;
              if (selected && source !== selected && target !== selected) {
                return {
                  ...data,
                  color: '#e2e8f0',
                };
              }

              return data;
            },
          },
        );

        instance.on('clickNode', ({ node }) => {
          onSelectNodeRef.current(node);
        });

        mountedInstance = instance;
        sigmaRef.current = instance;
        setWebglAvailable(true);

        const renderMs = Number((performance.now() - start).toFixed(2));
        onRenderTimingRef.current?.({ renderer: 'webgl', renderMs });
      } catch {
        if (!cancelled) {
          setWebglAvailable(false);
          onRenderTimingRef.current?.({ renderer: 'fallback', renderMs: 0 });
        }
      }
    })();

    return () => {
      cancelled = true;
      if (mountedInstance) {
        mountedInstance.kill();
      }
      sigmaRef.current = null;
    };
  }, [graph]);

  useEffect(() => {
    const instance = sigmaRef.current;
    if (instance) {
      instance.refresh({ skipIndexation: true });
    }
  }, [visibleNodeIds, selectedNodeId]);

  const sampleNodes = useMemo(() => {
    const list: GraphNodeData[] = [];
    for (const id of visibleNodeIds) {
      if (graph.hasNode(id)) {
        list.push(graph.getNodeAttributes(id));
      }
      if (list.length >= 12) break;
    }
    return list;
  }, [graph, visibleNodeIds]);

  return (
    <div className="graph-stage-wrapper">
      <div
        ref={containerRef}
        className="graph-canvas-container"
        data-testid="sigma-graph-canvas"
        aria-label={ES_STRINGS.graph.canvasAriaLabel}
      />
      {!webglAvailable ? (
        <div className="graph-fallback" data-testid="graph-webgl-fallback">
          <p className="panel-description">{ES_STRINGS.graph.webglFallbackNote}</p>
          <div className="action-row">
            {sampleNodes.map((node) => (
              <button
                key={node.id}
                type="button"
                className={
                  node.id === selectedNodeId ? 'btn-primary' : 'btn-secondary'
                }
                onClick={() => onSelectNode(node.id)}
              >
                {node.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
