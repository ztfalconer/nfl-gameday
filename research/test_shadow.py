"""Checks for the shadow test: frozen model file is intact, probabilities are coherent, both sides of a line add up, grading rules are right."""
import json, os, tempfile, hashlib, numpy as np, pandas as pd, shadow as S
H = os.path.dirname(os.path.abspath(__file__)); raw = open(f'{H}/frozen_v3.json', 'rb').read(); assert hashlib.sha256(raw).hexdigest() == open(f'{H}/frozen_v3.sha256').read().split()[0], 'frozen model file changed'
d = json.loads(raw)
for st in ('rush_yds', 'rec_yds', 'rec', 'pass_yds'):
    Z = S.Frozen(d, st)
    for m in ((.5, 8, 45, 90) if st != 'rec' else (.4, 2, 5)):
        for L in (.5, 3.5, 4, 24.5, 60.5):
            o, u = S.prob(Z, st, m, 'over', L), S.prob(Z, st, m, 'under', L); assert 0 <= o <= 1 and (abs(o + u - 1) < 1e-9 if L % 1 else o + u <= 1 + 1e-9)
        p = [S.prob(Z, st, m, 'atLeast', t) for t in (1, 3, 5, 8)]; assert all(a >= b - 1e-9 for a, b in zip(p, p[1:]))
    assert S.prob(Z, st, 5, 'over', 4.5) > S.prob(Z, st, 2, 'over', 4.5)
Z = S.Frozen(d, 'td'); assert .05 < S.prob(Z, 'td', .12, 'atLeast', 1) < .2
# grading: snap but no box-score line = zero (production voided these); no snap = void
t = tempfile.mkdtemp(); n = lambda f: f'{t}/{f}.parquet'
pd.DataFrame({'pfr_id': ['A', 'B', 'C'], 'gsis_id': ['a', 'b', 'c']}).to_parquet(n('players')); Q = dict(rushing_yards=0, receptions=3, passing_yards=0, rushing_tds=0, receiving_tds=1, special_teams_tds=0, attempts=0, carries=0, targets=4)
pd.DataFrame([dict(game_id='g', player_id='a', receiving_yards=40, **Q)]).to_parquet(n('stats_player_week_2026')); pd.DataFrame({'game_id': ['g', 'g'], 'pfr_player_id': ['A', 'B'], 'offense_snaps': [50, 12]}).to_parquet(n('snap_counts_2026')); pd.DataFrame({'game_id': ['g'], 'home_score': [20]}).to_csv(f'{t}/games.csv')
b = dict(game_id='g', season=2026, kickoff='2026-09-10T00:20Z', market='PLY'); f = [dict(b, id='1', gsis='a', stat='rec.yds', kind='over', line=39.5), dict(b, id='2', gsis='a', stat='rec.yds', kind='under', line=40), dict(b, id='3', gsis='b', stat='rec.rec', kind='under', line=.5), dict(b, id='4', gsis='b', stat='td', kind='atLeast', line=1), dict(b, id='5', gsis='c', stat='td', kind='atLeast', line=1), dict(b, id='6', gsis='a', stat='td', kind='atLeast', line=1)]
os.makedirs(f'{t}/v3'); open(f'{t}/v3/forecasts-2026.jsonl', 'w').writelines(json.dumps(x) + '\n' for x in f); S.grade(t, f'{t}/games.csv', None, f'{t}/v3'); r = {x['id']: x['result'] for x in S.jl(f'{t}/v3/grades.jsonl')}
assert r == {'1': 'win', '2': 'push', '3': 'win', '4': 'loss', '5': 'void', '6': 'win'}, r; S.grade(t, f'{t}/games.csv', None, f'{t}/v3'); assert len(S.jl(f'{t}/v3/grades.jsonl')) == 6
print('all checks passed')
