import Graph from 'graphology';

export type GraphNodeData = {
  id: string;
  label: string;
  folder: string;
  category: string;
  tags: string[];
  x: number;
  y: number;
  size: number;
  color: string;
  degree: number;
};

export type GraphEdgeData = {
  color: string;
  size: number;
};

export interface GraphFilters {
  folder: string | null;
  category: string | null;
  tag: string | null;
}

export interface GraphTimingReport {
  nodeCount: number;
  edgeCount: number;
  buildMs: number;
  layoutMs: number;
  filterMs: number;
  localGraphMs: number;
  hitTestMs: number;
}

export const DEMO_FOLDERS = [
  'Estudio',
  'Proyectos',
  'Lecturas',
  'Idiomas',
  'Matemáticas',
  'Historia',
] as const;

export const DEMO_CATEGORIES = [
  'estudio',
  'referencia',
  'borrador',
  'resumen',
] as const;

export const DEMO_TAGS = [
  'español',
  'gramática',
  'algoritmos',
  'notas',
  'repaso',
  'clave',
] as const;

const FOLDER_COLORS: Record<string, string> = {
  Estudio: '#0f766e',
  Proyectos: '#1d4ed8',
  Lecturas: '#b45309',
  Idiomas: '#7c3aed',
  Matemáticas: '#be123c',
  Historia: '#047857',
};

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getFolderClusterCenter(folderIndex: number): { cx: number; cy: number } {
  const angle = (folderIndex / DEMO_FOLDERS.length) * Math.PI * 2;
  const radius = 320;
  return {
    cx: Math.cos(angle) * radius,
    cy: Math.sin(angle) * radius,
  };
}

export function computeClusteredLayout(
  graph: Graph<GraphNodeData, GraphEdgeData>,
): void {
  const folderCounts = new Map<string, number>();
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  graph.forEachNode((nodeId, attrs) => {
    const folderIdx = DEMO_FOLDERS.indexOf(
      attrs.folder as (typeof DEMO_FOLDERS)[number],
    );
    const { cx, cy } = getFolderClusterCenter(folderIdx >= 0 ? folderIdx : 0);
    const localIndex = folderCounts.get(attrs.folder) ?? 0;
    folderCounts.set(attrs.folder, localIndex + 1);

    const r = 12 * Math.sqrt(localIndex + 1);
    const theta = localIndex * goldenAngle;
    graph.setNodeAttribute(nodeId, 'x', cx + Math.cos(theta) * r);
    graph.setNodeAttribute(nodeId, 'y', cy + Math.sin(theta) * r);
  });
}

export function buildSyntheticVaultGraph(
  nodeCount: number,
  avgEdgesPerNode = 3,
  seed = 42,
): Graph<GraphNodeData, GraphEdgeData> {
  const graph = new Graph<GraphNodeData, GraphEdgeData>({
    multi: false,
    type: 'directed',
  });
  const rand = createMulberry32(seed);
  const folderBuckets = new Map<string, string[]>();

  for (const folder of DEMO_FOLDERS) {
    folderBuckets.set(folder, []);
  }

  for (let i = 0; i < nodeCount; i += 1) {
    const folder = DEMO_FOLDERS[i % DEMO_FOLDERS.length];
    const category = DEMO_CATEGORIES[(i + Math.floor(rand() * 4)) % DEMO_CATEGORIES.length];
    const tag1 = DEMO_TAGS[i % DEMO_TAGS.length];
    const tag2 = DEMO_TAGS[(i + 2 + Math.floor(rand() * 3)) % DEMO_TAGS.length];
    const tags = tag1 === tag2 ? [tag1] : [tag1, tag2];
    const id = `${folder}/Nota-${String(i + 1).padStart(4, '0')}.md`;

    graph.addNode(id, {
      id,
      label: `Nota ${i + 1} (${folder})`,
      folder,
      category,
      tags,
      x: 0,
      y: 0,
      size: 3,
      color: FOLDER_COLORS[folder] ?? '#0f766e',
      degree: 0,
    });

    folderBuckets.get(folder)!.push(id);
  }

  computeClusteredLayout(graph);

  const allNodes = graph.nodes();
  const targetEdges = Math.max(0, nodeCount * avgEdgesPerNode);
  let attempts = 0;
  const maxAttempts = targetEdges * 6 + 100;

  while (graph.size < targetEdges && attempts < maxAttempts && nodeCount > 1) {
    attempts += 1;
    const srcIdx = Math.floor(rand() * nodeCount);
    const srcId = allNodes[srcIdx];
    const srcFolder = graph.getNodeAttribute(srcId, 'folder');

    let dstId: string;
    if (rand() < 0.7) {
      const bucket = folderBuckets.get(srcFolder)!;
      dstId = bucket[Math.floor(rand() * bucket.length)];
    } else {
      dstId = allNodes[Math.floor(rand() * nodeCount)];
    }

    if (srcId === dstId || graph.hasDirectedEdge(srcId, dstId)) {
      continue;
    }

    graph.addDirectedEdge(srcId, dstId, {
      color: '#cbd5e1',
      size: 1,
    });
  }

  graph.forEachNode((nodeId) => {
    const degree = graph.degree(nodeId);
    graph.setNodeAttribute(nodeId, 'degree', degree);
    graph.setNodeAttribute(
      nodeId,
      'size',
      Math.min(14, Number((2.5 + Math.sqrt(degree) * 1.4).toFixed(2))),
    );
  });

  return graph;
}

export function filterGraph(
  graph: Graph<GraphNodeData, GraphEdgeData>,
  filters: GraphFilters,
): Set<string> {
  const visible = new Set<string>();
  graph.forEachNode((nodeId, attrs) => {
    if (filters.folder && attrs.folder !== filters.folder) {
      return;
    }
    if (filters.category && attrs.category !== filters.category) {
      return;
    }
    if (filters.tag && !attrs.tags.includes(filters.tag)) {
      return;
    }
    visible.add(nodeId);
  });
  return visible;
}

export function extractLocalGraph(
  graph: Graph<GraphNodeData, GraphEdgeData>,
  activeNodeId: string,
  hops = 1,
): Graph<GraphNodeData, GraphEdgeData> {
  const local = new Graph<GraphNodeData, GraphEdgeData>({
    multi: false,
    type: 'directed',
  });

  if (!graph.hasNode(activeNodeId)) {
    return local;
  }

  const visited = new Set<string>([activeNodeId]);
  let frontier: string[] = [activeNodeId];

  for (let depth = 0; depth < hops; depth += 1) {
    const nextFrontier: string[] = [];
    for (const current of frontier) {
      for (const neighbor of graph.neighbors(current)) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          nextFrontier.push(neighbor);
        }
      }
    }
    frontier = nextFrontier;
    if (frontier.length === 0) break;
  }

  for (const nodeId of visited) {
    local.addNode(nodeId, { ...graph.getNodeAttributes(nodeId) });
  }

  for (const nodeId of visited) {
    graph.forEachOutEdge(nodeId, (_edge, attrs, source, target) => {
      if (visited.has(target) && !local.hasDirectedEdge(source, target)) {
        local.addDirectedEdge(source, target, { ...attrs });
      }
    });
  }

  return local;
}

export function findNearestNode(
  graph: Graph<GraphNodeData, GraphEdgeData>,
  x: number,
  y: number,
  maxRadius: number,
): string | null {
  let bestId: string | null = null;
  let bestDistSq = maxRadius * maxRadius;

  graph.forEachNode((nodeId, attrs) => {
    const dx = attrs.x - x;
    const dy = attrs.y - y;
    const distSq = dx * dx + dy * dy;
    if (distSq <= bestDistSq) {
      bestDistSq = distSq;
      bestId = nodeId;
    }
  });

  return bestId;
}

export function findHubNodeId(
  graph: Graph<GraphNodeData, GraphEdgeData>,
): string | null {
  let hubId: string | null = null;
  let maxDegree = -1;

  graph.forEachNode((nodeId, attrs) => {
    if (
      attrs.degree > maxDegree ||
      (attrs.degree === maxDegree && hubId !== null && nodeId < hubId)
    ) {
      maxDegree = attrs.degree;
      hubId = nodeId;
    }
  });

  return hubId;
}

export function runLargeGraphBenchmark(
  nodeCount: number,
  avgEdgesPerNode = 3,
): GraphTimingReport {
  const buildStart = performance.now();
  const graph = buildSyntheticVaultGraph(nodeCount, avgEdgesPerNode, 42);
  const buildMs = Number((performance.now() - buildStart).toFixed(2));

  const layoutStart = performance.now();
  computeClusteredLayout(graph);
  const layoutMs = Number((performance.now() - layoutStart).toFixed(2));

  const filterStart = performance.now();
  filterGraph(graph, {
    folder: DEMO_FOLDERS[0],
    category: DEMO_CATEGORIES[0],
    tag: DEMO_TAGS[0],
  });
  const filterMs = Number((performance.now() - filterStart).toFixed(2));

  const hubId = findHubNodeId(graph) ?? graph.nodes()[0];
  const localStart = performance.now();
  extractLocalGraph(graph, hubId, 1);
  const localGraphMs = Number((performance.now() - localStart).toFixed(2));

  const hitStart = performance.now();
  for (let i = 0; i < 20; i += 1) {
    const center = getFolderClusterCenter(i % DEMO_FOLDERS.length);
    findNearestNode(graph, center.cx + i * 3, center.cy - i * 2, 120);
  }
  const hitTestMs = Number((performance.now() - hitStart).toFixed(2));

  return {
    nodeCount: graph.order,
    edgeCount: graph.size,
    buildMs,
    layoutMs,
    filterMs,
    localGraphMs,
    hitTestMs,
  };
}
