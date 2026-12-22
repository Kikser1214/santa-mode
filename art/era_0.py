"""Era 0, Night One: the town that is already in the game. Santa brings the gifts; the van asks NO QUESTIONS."""
from erakit import *

start(0)
island(dents=steps([(-8.6, -3.0), (-4.5, -5.6), (-1.4, -5.0)], 0.75, 0.24, 0.2, 0.15) + tracks([(1.6, 1.2), (3.6, 0.2), (9.4, -2.2)], 1.1))

# the tree, every stage of it
T, TS = (0.4, 4.6), 0.455
lib = library('world_tree')
for k in list(lib):
    if k.startswith('star') or lib[k].type != 'MESH':
        continue
    use('world_tree', k, on(*T), 0, TS)
use('world_tree', 'star_s0', (T[0], T[1], ground(*T) + (21.45 + 1.1) * TS), CAM_AZ - 8, TS * 1.4)

# the workshop, busy
W = on(-5.1, -0.4, 0.05)
use('bld_workshop', 'workshop_3', W, 30, 0.6)
smoke((-7.1, 1.6, 6.3), 0.62, 5, 0.95, (0.35, 0.1), seed=2)
# the sleigh on its dock
use('bld_dock', 'dock', on(6.0, 1.2), 22, 1.25)
# the van and its opinion
van(on(4.6, -5.2, 0.05), 24, 1.08)
s = santa('carry', on(-1.0, -5.0), 58, 1.75)
hold_gifts(s, 4, 1.15, 1)
elf('crafter', 'carry', on(-3.6, -7.0), 40, seed=3)
elf('fixer', 'idle', on(1.6, -7.7), 20, seed=5)
gift_pile((-7.3, -4.6), 4, 1.3, 4)
tree(on(-8.2, 3.6), 5.2, 'pine_a', 1)
tree(on(6.7, 5.4), 5.6, 'pine_a', 2)
tree(on(7.8, 3.4), 3.2, 'pine_b', 3)
tree(on(-5.4, 7.2), 4.6, 'pine_b', 4)
use('world_decor', 'lamp_post', on(1.9, -1.9), 40, 0.62)
standard_marks()
finish()
