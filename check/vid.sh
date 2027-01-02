# 作りものの動画（作りものの絵をゆっくり寄せたもの＋音）。撮った場所のつもりの印も入れる
set -e; mkdir -p check/vid; A=check/art; F="ffmpeg -v error -y"
mk(){ $F -loop 1 -framerate 30 -i $A/$1.jpg -f lavfi -i "sine=$4:r=44100" -vf "scale=1920:-2,zoompan=z='1+0.0004*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1280x$3:fps=30,noise=alls=6:allf=t,format=yuv420p" -t $5 -c:v libx264 -preset ultrafast -b:v ${6}M -minrate ${6}M -maxrate ${6}M -bufsize ${6}M -x264-params nal-hrd=cbr:keyint=60 -c:a aac -metadata location="+35.6586+139.7454/" -metadata creation_time="2026-12-20T05:30:00Z" $7 check/vid/$2; }
mk piano piano.mp4 880 440 40 6 "-metadata make=SECRETMAKER -movflags use_metadata_tags" & mk keys keys.mp4 914 660 8 3 "" & mk piano iphone.mov 880 440 6 3 "-timecode 01:02:03:04" & 
$F -loop 1 -framerate 30 -i $A/piano.jpg -f lavfi -i "sine=300" -vf "scale=640:440,format=yuv420p" -t 3 -c:v libx265 -tag:v hvc1 -x265-params log-level=error -preset ultrafast -c:a aac check/vid/hevc.mov &
wait; $F -i check/vid/keys.mp4 -c:v copy -c:a ac3 -b:a 384k check/vid/dolby.mp4; cp check/vid/piano.mp4 check/vid/linkedpianomovie.mp4; ls -la check/vid; (head -c 32 check/vid/keys.mp4; ) > /tmp/huge.mp4; truncate -s 501M /tmp/huge.mp4
