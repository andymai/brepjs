/** One reference within a system. A parent chain terminates at that same system. */
export interface ClassificationReferenceNode {
  readonly code: string;
  /** The reference label (IfcClassificationReference.Name). */
  readonly description?: string | undefined;
  readonly referenceDescription?: string | undefined;
  readonly referenceLocation?: string | undefined;
  readonly parent?: ClassificationReferenceNode | undefined;
}

export interface ClassificationRef extends ClassificationReferenceNode {
  readonly system: string;
  readonly source?: string | undefined;
  readonly edition?: string | undefined;
  readonly editionDate?: string | undefined;
  /** Classification system URI, separate from an individual reference's URI. */
  readonly location?: string | undefined;
  readonly systemDescription?: string | undefined;
}
