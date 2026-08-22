export interface DiffArtifact {
  comparisonId: string;
  contentType: 'image/png';
  data: Buffer;
}

export interface DiffArtifactRepository {
  save(artifact: DiffArtifact): void;
  findByComparisonId(comparisonId: string): DiffArtifact | undefined;
}

export class InMemoryDiffArtifactRepository implements DiffArtifactRepository {
  private readonly artifacts = new Map<string, DiffArtifact>();

  save(artifact: DiffArtifact): void {
    this.artifacts.set(artifact.comparisonId, artifact);
  }

  findByComparisonId(comparisonId: string): DiffArtifact | undefined {
    return this.artifacts.get(comparisonId);
  }
}
