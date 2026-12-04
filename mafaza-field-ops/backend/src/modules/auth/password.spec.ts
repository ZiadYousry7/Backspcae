import { passwordPolicyErrors } from './password';

describe('password policy', () => {
  it('accepts a strong password', () => expect(passwordPolicyErrors('Mafaza@2026')).toEqual([]));
  it.each([
    ['short', 'Ab1!'], ['no upper', 'mafaza@2026'], ['no lower', 'MAFAZA@2026'], ['no digit', 'Mafaza@abcd'], ['no symbol', 'Mafaza20266'],
  ])('rejects %s', (_n, p) => expect(passwordPolicyErrors(p).length).toBeGreaterThan(0));
  it('rejects passwords containing the username', () => expect(passwordPolicyErrors('Coord1@2026x', 'coord1')).toContain('must not contain the username'));
});
