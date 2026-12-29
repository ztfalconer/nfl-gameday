"""Shape check for the OddsPapi season pull (labels only, no prices)."""
import json, collections, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import oddspapi_pull as O
m = O.markets(); print({k: len(v) for k, v in m.items()}); raw = O.rows(O.get('markets', sportId=14)); x = next(r for r in raw if 'Over Under Player Rush Yards' in r.get('marketName', '')); print(json.dumps(x)[:700])
for r in (('players', dict(sportId=14)), ('participants', dict(sportId=14)), ('account', {})):
    a = O.get(r[0], **r[1]); print(r[0], type(a).__name__, len(a) if a else 0, str({k: v for k, v in a.items() if 'key' not in k.lower() and 'mail' not in k.lower()} if isinstance(a, dict) and r[0] == 'account' else a)[:400] if r[0] != 'account' else sorted(a or {}))
