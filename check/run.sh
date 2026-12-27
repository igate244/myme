timeout 200 bash -c 'until pgrep -f "emulator|qemu" >/dev/null || exit 1; until [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = 1 ]; do sleep 2; done' || { tail -30 /tmp/emu.log; exit 1; }
sleep 15; adb shell settings put global window_animation_scale 0; adb shell settings put global transition_animation_scale 0; adb shell input keyevent 82
python3 -m pip install -q --break-system-packages pillow; timeout 900 python3 -u check/check.py $1; r=$?; python3 check/sheet.py '/tmp/out/*.png' 300 6 680; exit $r
