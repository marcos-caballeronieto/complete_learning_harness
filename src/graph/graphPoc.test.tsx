import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ES_STRINGS } from '../i18n/es';
import { GraphPocPanel } from './GraphPocPanel';
import {
  DEMO_CATEGORIES,
  DEMO_FOLDERS,
  DEMO_TAGS,
  buildSyntheticVaultGraph,
  extractLocalGraph,
  filterGraph,
  findHubNodeId,
  runLargeGraphBenchmark,
} from './graphEngine';

describe('Large-node graph POC (FR-33, FR-34, FR-35, FR-36, FR-37)', () => {
  it('FR-37: benchmarks 3,000 nodes and ~9,000 edges within interactive thresholds', () => {
    const report = runLargeGraphBenchmark(3000, 3);
    console.info(
      `[Graph POC 3k] nodes=${report.nodeCount} edges=${report.edgeCount} build=${report.buildMs}ms layout=${report.layoutMs}ms filter=${report.filterMs}ms local=${report.localGraphMs}ms hitTest20=${report.hitTestMs}ms`,
    );

    expect(report.nodeCount).toBe(3000);
    expect(report.edgeCount).toBeGreaterThanOrEqual(6000);
    expect(report.buildMs).toBeLessThan(2000);
    expect(report.filterMs).toBeLessThan(200);
    expect(report.localGraphMs).toBeLessThan(100);
    expect(report.hitTestMs).toBeLessThan(200);
  });

  it('FR-37: benchmarks 5,000 nodes and ~15,000 edges within interactive thresholds', () => {
    const report = runLargeGraphBenchmark(5000, 3);
    console.info(
      `[Graph POC 5k] nodes=${report.nodeCount} edges=${report.edgeCount} build=${report.buildMs}ms layout=${report.layoutMs}ms filter=${report.filterMs}ms local=${report.localGraphMs}ms hitTest20=${report.hitTestMs}ms`,
    );

    expect(report.nodeCount).toBe(5000);
    expect(report.edgeCount).toBeGreaterThanOrEqual(10000);
    expect(report.buildMs).toBeLessThan(3000);
    expect(report.filterMs).toBeLessThan(300);
    expect(report.localGraphMs).toBeLessThan(100);
  });

  it('FR-33, FR-36: filters deterministically with AND semantics and extracts 1-hop local graph', () => {
    const graphA = buildSyntheticVaultGraph(600, 3, 42);
    const graphB = buildSyntheticVaultGraph(600, 3, 42);

    const filters = {
      folder: DEMO_FOLDERS[0],
      category: DEMO_CATEGORIES[0],
      tag: DEMO_TAGS[0],
    };

    const visibleA = Array.from(filterGraph(graphA, filters)).sort();
    const visibleB = Array.from(filterGraph(graphB, filters)).sort();
    expect(visibleA).toEqual(visibleB);
    expect(visibleA.length).toBeGreaterThan(0);

    for (const id of visibleA) {
      const attrs = graphA.getNodeAttributes(id);
      expect(attrs.folder).toBe(filters.folder);
      expect(attrs.category).toBe(filters.category);
      expect(attrs.tags).toContain(filters.tag);
    }

    const hubId = findHubNodeId(graphA)!;
    const expectedNeighborhood = new Set([hubId, ...graphA.neighbors(hubId)]);
    const local = extractLocalGraph(graphA, hubId, 1);

    expect(local.order).toBe(expectedNeighborhood.size);
    for (const nodeId of local.nodes()) {
      expect(expectedNeighborhood.has(nodeId)).toBe(true);
    }
  });

  it('FR-33, FR-34, FR-35, FR-36, FR-37: renders 3,000-node GraphPocPanel, filters, selects a node, and toggles local view', () => {
    render(<GraphPocPanel autoLoad initialNodeCount={3000} />);

    expect(screen.getByTestId('graph-visible-count')).toHaveTextContent(
      '3000 / 3000',
    );
    expect(screen.getByTestId('selected-node-banner')).toBeInTheDocument();

    // Filter by folder
    const folderSelect = screen.getByLabelText(ES_STRINGS.graph.filters.folder);
    fireEvent.change(folderSelect, { target: { value: DEMO_FOLDERS[0] } });
    expect(screen.getByTestId('graph-visible-count')).toHaveTextContent(
      '500 / 3000',
    );

    // Clear filters back to full graph
    fireEvent.click(
      screen.getByRole('button', { name: ES_STRINGS.graph.filters.clear }),
    );
    expect(screen.getByTestId('graph-visible-count')).toHaveTextContent(
      '3000 / 3000',
    );

    // Select a sample node in fallback canvas (jsdom has no WebGL2)
    const fallback = screen.getByTestId('graph-webgl-fallback');
    const firstSampleButton = fallback.querySelector('button')!;
    const clickedLabel = firstSampleButton.textContent!;
    fireEvent.click(firstSampleButton);

    expect(screen.getByTestId('selected-node-banner')).toHaveTextContent(
      clickedLabel,
    );

    // Switch to local 1-hop graph
    fireEvent.click(
      screen.getByRole('tab', { name: ES_STRINGS.graph.localViewButton }),
    );
    const localText = screen.getByTestId('graph-visible-count').textContent ?? '';
    expect(localText).not.toBe('3000 / 3000');

    // Switch back to full graph
    fireEvent.click(
      screen.getByRole('tab', { name: ES_STRINGS.graph.fullViewButton }),
    );
    expect(screen.getByTestId('graph-visible-count')).toHaveTextContent(
      '3000 / 3000',
    );
  });
});
