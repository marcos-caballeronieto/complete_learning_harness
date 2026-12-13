import { useCallback, useEffect, useMemo, useState } from 'react';
import Graph from 'graphology';
import { ES_STRINGS } from '../i18n/es';
import {
  DEMO_CATEGORIES,
  DEMO_FOLDERS,
  DEMO_TAGS,
  buildSyntheticVaultGraph,
  extractLocalGraph,
  filterGraph,
  findHubNodeId,
  type GraphEdgeData,
  type GraphFilters,
  type GraphNodeData,
} from './graphEngine';
import { SigmaGraphCanvas } from './SigmaGraphCanvas';

export type GraphViewMode = 'full' | 'local';

export interface GraphPocPanelProps {
  autoLoad?: boolean;
  initialNodeCount?: number;
}

const EMPTY_FILTERS: GraphFilters = {
  folder: null,
  category: null,
  tag: null,
};

export function GraphPocPanel({
  autoLoad = false,
  initialNodeCount = 3000,
}: GraphPocPanelProps) {
  const [nodeCount, setNodeCount] = useState<number>(initialNodeCount);
  const [fullGraph, setFullGraph] = useState<Graph<
    GraphNodeData,
    GraphEdgeData
  > | null>(null);
  const [viewMode, setViewMode] = useState<GraphViewMode>('full');
  const [filters, setFilters] = useState<GraphFilters>(EMPTY_FILTERS);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const [buildMs, setBuildMs] = useState<number | null>(null);
  const [renderTiming, setRenderTiming] = useState<{
    renderer: 'webgl' | 'fallback';
    renderMs: number;
  } | null>(null);
  const [interactionMs, setInteractionMs] = useState<number>(0);

  const loadGraph = useCallback((count: number) => {
    const start = performance.now();
    const created = buildSyntheticVaultGraph(count, 3, 42);
    const elapsed = Number((performance.now() - start).toFixed(2));
    const hub = findHubNodeId(created);

    setFullGraph(created);
    setSelectedNodeId(hub);
    setViewMode('full');
    setFilters(EMPTY_FILTERS);
    setBuildMs(elapsed);
    setInteractionMs(0);
  }, []);

  useEffect(() => {
    if (autoLoad) {
      loadGraph(initialNodeCount);
    }
  }, [autoLoad, initialNodeCount, loadGraph]);

  const activeGraph = useMemo(() => {
    if (!fullGraph) return null;
    if (viewMode === 'local' && selectedNodeId && fullGraph.hasNode(selectedNodeId)) {
      return extractLocalGraph(fullGraph, selectedNodeId, 1);
    }
    return fullGraph;
  }, [fullGraph, selectedNodeId, viewMode]);

  const visibleNodeIds = useMemo(() => {
    if (!activeGraph) return new Set<string>();
    const start = performance.now();
    const visible = filterGraph(activeGraph, filters);
    const elapsed = Number((performance.now() - start).toFixed(2));
    setInteractionMs(elapsed);
    return visible;
  }, [activeGraph, filters]);

  const selectedNode = useMemo(() => {
    if (!fullGraph || !selectedNodeId || !fullGraph.hasNode(selectedNodeId)) {
      return null;
    }
    return fullGraph.getNodeAttributes(selectedNodeId);
  }, [fullGraph, selectedNodeId]);

  const handleSelectHub = useCallback(() => {
    if (!fullGraph) return;
    const start = performance.now();
    const hub = findHubNodeId(fullGraph);
    setSelectedNodeId(hub);
    setInteractionMs(Number((performance.now() - start).toFixed(2)));
  }, [fullGraph]);

  const handleChangeViewMode = useCallback((nextMode: GraphViewMode) => {
    const start = performance.now();
    setViewMode(nextMode);
    setInteractionMs(Number((performance.now() - start).toFixed(2)));
  }, []);

  const handleClearFilters = useCallback(() => {
    setFilters(EMPTY_FILTERS);
    setViewMode('full');
  }, []);

  return (
    <section className="panel" aria-labelledby="graph-heading">
      <div className="panel-header">
        <h2 id="graph-heading">{ES_STRINGS.graph.heading}</h2>
        <div className="action-row">
          {[500, 3000, 5000].map((preset) => (
            <button
              key={preset}
              type="button"
              className={nodeCount === preset ? 'btn-primary' : 'btn-secondary'}
              onClick={() => {
                setNodeCount(preset);
                if (fullGraph) {
                  loadGraph(preset);
                }
              }}
            >
              {preset} {ES_STRINGS.graph.nodesUnit}
            </button>
          ))}
          <button
            type="button"
            className="btn-primary"
            onClick={() => loadGraph(nodeCount)}
          >
            {fullGraph
              ? ES_STRINGS.graph.reloadButton
              : ES_STRINGS.graph.loadButton}
          </button>
        </div>
      </div>

      <p className="panel-description">{ES_STRINGS.graph.description}</p>

      {!fullGraph || !activeGraph ? (
        <p className="panel-description">{ES_STRINGS.graph.idleHint}</p>
      ) : (
        <>
          <div className="graph-controls">
            <div className="mode-tabs" role="tablist" aria-label={ES_STRINGS.graph.viewLabel}>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'full'}
                className={viewMode === 'full' ? 'btn-primary' : 'btn-secondary'}
                onClick={() => handleChangeViewMode('full')}
              >
                {ES_STRINGS.graph.fullViewButton}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'local'}
                className={viewMode === 'local' ? 'btn-primary' : 'btn-secondary'}
                onClick={() => handleChangeViewMode('local')}
                disabled={!selectedNodeId}
              >
                {ES_STRINGS.graph.localViewButton}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleSelectHub}
              >
                {ES_STRINGS.graph.selectHubButton}
              </button>
            </div>

            <div className="graph-filters">
              <label className="filter-field">
                <span>{ES_STRINGS.graph.filters.folder}</span>
                <select
                  aria-label={ES_STRINGS.graph.filters.folder}
                  value={filters.folder ?? ''}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      folder: e.target.value || null,
                    }))
                  }
                >
                  <option value="">{ES_STRINGS.graph.filters.all}</option>
                  {DEMO_FOLDERS.map((folder) => (
                    <option key={folder} value={folder}>
                      {folder}
                    </option>
                  ))}
                </select>
              </label>

              <label className="filter-field">
                <span>{ES_STRINGS.graph.filters.category}</span>
                <select
                  aria-label={ES_STRINGS.graph.filters.category}
                  value={filters.category ?? ''}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      category: e.target.value || null,
                    }))
                  }
                >
                  <option value="">{ES_STRINGS.graph.filters.all}</option>
                  {DEMO_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>

              <label className="filter-field">
                <span>{ES_STRINGS.graph.filters.tag}</span>
                <select
                  aria-label={ES_STRINGS.graph.filters.tag}
                  value={filters.tag ?? ''}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      tag: e.target.value || null,
                    }))
                  }
                >
                  <option value="">{ES_STRINGS.graph.filters.all}</option>
                  {DEMO_TAGS.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                className="btn-secondary"
                onClick={handleClearFilters}
              >
                {ES_STRINGS.graph.filters.clear}
              </button>
            </div>
          </div>

          <dl className="diagnostics-grid">
            <div className="diag-item">
              <dt>{ES_STRINGS.graph.metrics.visibleNodes}</dt>
              <dd data-testid="graph-visible-count">
                {visibleNodeIds.size} / {activeGraph.order}
              </dd>
            </div>
            <div className="diag-item">
              <dt>{ES_STRINGS.graph.metrics.edges}</dt>
              <dd>{activeGraph.size}</dd>
            </div>
            <div className="diag-item">
              <dt>{ES_STRINGS.graph.metrics.renderer}</dt>
              <dd>
                {renderTiming?.renderer === 'webgl'
                  ? ES_STRINGS.graph.rendererWebgl
                  : ES_STRINGS.graph.rendererFallback}
              </dd>
            </div>
            <div className="diag-item">
              <dt>{ES_STRINGS.graph.metrics.buildTime}</dt>
              <dd>{buildMs ?? 0} ms</dd>
            </div>
            <div className="diag-item">
              <dt>{ES_STRINGS.graph.metrics.renderTime}</dt>
              <dd>{renderTiming?.renderMs ?? 0} ms</dd>
            </div>
            <div className="diag-item">
              <dt>{ES_STRINGS.graph.metrics.interactionTime}</dt>
              <dd>{interactionMs} ms</dd>
            </div>
          </dl>

          {selectedNode ? (
            <div className="selected-node-banner" data-testid="selected-node-banner">
              <strong>
                {ES_STRINGS.graph.selectedNodeLabel}: {selectedNode.label}
              </strong>
              <span>
                {ES_STRINGS.graph.filters.folder}: {selectedNode.folder} ·{' '}
                {ES_STRINGS.graph.filters.category}: {selectedNode.category} ·{' '}
                {ES_STRINGS.graph.filters.tag}: {selectedNode.tags.join(', ')} ·{' '}
                {ES_STRINGS.graph.connectionsLabel}: {selectedNode.degree}
              </span>
            </div>
          ) : null}

          <SigmaGraphCanvas
            graph={activeGraph}
            visibleNodeIds={visibleNodeIds}
            selectedNodeId={selectedNodeId}
            onSelectNode={(nodeId) => {
              const start = performance.now();
              setSelectedNodeId(nodeId);
              setInteractionMs(Number((performance.now() - start).toFixed(2)));
            }}
            onRenderTiming={setRenderTiming}
          />
        </>
      )}
    </section>
  );
}
