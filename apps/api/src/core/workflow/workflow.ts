export class WorkflowTransitionError extends Error {
  constructor(from: string, to: string) {
    super(`Transition ${from} -> ${to} is not allowed`);
    this.name = 'WorkflowTransitionError';
  }
}

export interface WorkflowDefinition<S extends string> {
  readonly initial: S;
  /** For each status, the statuses it may move to. Empty list = terminal. */
  readonly transitions: Readonly<Record<S, readonly S[]>>;
}

export function defineWorkflow<S extends string>(
  def: WorkflowDefinition<S>,
): WorkflowDefinition<S> {
  const known = new Set(Object.keys(def.transitions));
  if (!known.has(def.initial)) {
    throw new Error(`Initial status "${def.initial}" is not declared`);
  }
  for (const [from, targets] of Object.entries<readonly string[]>(
    def.transitions,
  )) {
    for (const to of targets) {
      if (!known.has(to))
        throw new Error(`"${from}" targets undeclared status "${to}"`);
    }
  }
  return def;
}

export const allowedFrom = <S extends string>(
  def: WorkflowDefinition<S>,
  from: S,
): readonly S[] => def.transitions[from] ?? [];

export const canTransition = <S extends string>(
  def: WorkflowDefinition<S>,
  from: S,
  to: S,
): boolean => allowedFrom(def, from).includes(to);

export function assertTransition<S extends string>(
  def: WorkflowDefinition<S>,
  from: S,
  to: S,
): void {
  if (!canTransition(def, from, to))
    throw new WorkflowTransitionError(from, to);
}

export const isTerminal = <S extends string>(
  def: WorkflowDefinition<S>,
  s: S,
): boolean => allowedFrom(def, s).length === 0;
