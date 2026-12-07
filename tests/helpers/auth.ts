export type ScenarioGroup = 'public' | 'negative-auth' | 'token-required';
export type SyntheticIdentity = 'public' | 'missing' | 'invalid' | 'synthetic';

export function scenarioIdentity(group: ScenarioGroup, invalidBearer = false): SyntheticIdentity {
  if (group === 'token-required') return 'synthetic';
  if (group === 'negative-auth') return invalidBearer ? 'invalid' : 'missing';
  return 'public';
}
