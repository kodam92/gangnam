# a_roads.py 를 다시 돌렸으면 bak/A_before_clip.pkl 을 지우고 시작한다
set -e
python3 a2_clip.py; python3 b_tiles.py 2>&1 | tail -1 | cut -c1-90
python3 c_street.py 2>&1 | grep -i "error\|saved"; python3 d_build.py 2>&1 | tail -1 | cut -c1-90; python3 e_pack.py 2>&1 | tail -1 | cut -c1-90; cp ../gangnam/data/world.json raw/world0.json; python3 f_paths.py 2>&1 | grep "blocked\|left"; rm -f ../gangnam/data/world_full.json
cd ../gangnam; python3 tools/h_spurs.py | grep len
