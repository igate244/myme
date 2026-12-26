set -x
sleep 5; head -20 /tmp/out/emu.log
timeout 240 bash -c 'until [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = 1 ]; do sleep 2; done' || { tail -30 /tmp/out/emu.log; exit 1; }
adb shell settings put global window_animation_scale 0; adb shell settings put global transition_animation_scale 0; adb shell input keyevent 82
python3 -m pip install -q --break-system-packages pillow; timeout 640 python3 -u check/check.py $1; tail -5 /tmp/fb.log; cp /tmp/server.log /tmp/fb.log /tmp/out/
