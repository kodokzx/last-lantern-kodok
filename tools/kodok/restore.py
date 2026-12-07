"""Put the game's original fighters and title paintings back (undo the Kodok sheets). Run from the repo root: python -I tools/kodok/restore.py"""
import os
import shutil

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ORIG = os.path.join(ROOT, 'tools', 'kodok', 'orig')
for n in ['archer', 'wickguard', 'lamplighter']:
    for suf in ['', '@half']:
        shutil.copy(os.path.join(ORIG, n + suf + '.webp'), os.path.join(ROOT, 'public', 'assets', 'atlas', n + suf + '.webp'))
for n in ['title_wide', 'title_tall']:
    shutil.copy(os.path.join(ORIG, n + '.webp'), os.path.join(ROOT, 'public', 'assets', 'ui', n + '.webp'))
shutil.copy(os.path.join(ORIG, 'atlas.json'), os.path.join(ROOT, 'src', 'data', 'atlas.json'))
print('original sheets restored')
