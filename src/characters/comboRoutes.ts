import { SkillSequenceId } from '../core/skillTypes';

/** Three recommended combo routes per fighter: starter -> middle -> finisher. */
export const COMBO_ROUTES: Record<string, SkillSequenceId[][]> = {
  pikachu: [['1', '12', '23'], ['2', '13', '312'], ['3', '31', '321']],
  cinnamoroll: [['1', '21', '123'], ['2', '13', '231'], ['3', '32', '321']],
  spiderman: [['1', '12', '312'], ['2', '23', '132'], ['3', '31', '321']],
  avocado: [['1', '13', '231'], ['2', '21', '123'], ['3', '32', '321']],
  aooni: [['1', '2', '12', '23'], ['12', '23', '32'], ['123', '321']],
  steelgate: [['1', '12', '123'], ['2', '13', '312'], ['3', '31', '321']],
  donggua: [['1', '21', '231'], ['2', '13', '123'], ['3', '32', '321']],
  xiyuxu: [['1', '12', '231'], ['2', '23', '312'], ['3', '31', '321']],
};

export function recommendedNext(characterId: string, skillId: SkillSequenceId): SkillSequenceId[] {
  const out: SkillSequenceId[] = [];
  for (const route of COMBO_ROUTES[characterId] ?? []) {
    const i = route.indexOf(skillId);
    if (i >= 0 && i + 1 < route.length && !out.includes(route[i + 1])) out.push(route[i + 1]);
  }
  return out;
}
