#!/bin/sh
# Contact sheet of a film: sh tools/film/sheet.sh in.mp4 out.jpg [fps 1] [cols 4] [width 480] [start] [length]
ffmpeg -y -loglevel error ${6:+-ss $6} ${7:+-t $7} -i "$1" -vf "fps=${3:-1},scale=${5:-480}:-2,drawtext=fontfile=C\\\\:/Windows/Fonts/arialbd.ttf:text='%{pts\:flt}':x=6:y=6:fontsize=20:fontcolor=white:borderw=2,tile=${4:-4}x40:padding=4" -frames:v 1 "$2.png" && ffmpeg -y -loglevel error -i "$2.png" -vf "cropdetect=limit=8:round=2:skip=0" -f null - 2>/dev/null; python -c "
import sys
from PIL import Image,ImageChops
im=Image.open('$2.png').convert('RGB');b=im.getbbox();im.crop(b).save('$2',quality=88)"; rm -f "$2.png"
