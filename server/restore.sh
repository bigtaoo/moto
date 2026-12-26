#!/bin/sh
# P14: puts off-site backups (server/watch/) back into a data folder. Needs only sh, tar and gzip.
#
#   sh restore.sh DATA_DIR ARCHIVE...      e.g.  sh restore.sh ~/dummy-brawl/data restore/*.tar.gz
#
# An archive is one day: events-DAY.ndjson, and the ghost boards and config.json as they were when it was
# packed. Of the boards and the config the newest archive's are taken. Nothing already in DATA_DIR is ever
# replaced, and running it twice changes nothing. A file that is there and differs is kept and named, and the
# exit code is 3: look at it, and if the backup is the right one, move it away and run this again.
set -euf

[ $# -ge 2 ] || { echo "usage: sh restore.sh DATA_DIR ARCHIVE..." >&2; exit 2; }
data=$1
shift
# every archive is read to its end before anything is written: gzip's checksum says whether it is whole
for a in "$@"; do
  case "${a##*/}" in
    [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9].tar.gz) ;;
    *) echo "$a: not named YYYY-MM-DD.tar.gz, nothing restored" >&2; exit 2 ;;
  esac
  gzip -t "$a" || { echo "$a is damaged, nothing restored" >&2; exit 1; }
done
mkdir -p "$data"
# beside the target, so that putting a file in place is a rename and never a copy cut short
stage="$data/.restore.$$"
trap 'rm -rf "$stage"' EXIT

mkdir "$stage"
# split the lists below at line ends only, so a folder may have a space in its name
IFS='
'
# oldest first, each on top of the one before: what stays is the newest of everything. Names are days, so
# sorted by name is sorted by date, whatever folders they are in
for a in $(for f in "$@"; do echo "${f##*/} $f"; done | sort | cut -d' ' -f2-); do
  gzip -dc "$a" | tar xf - -C "$stage"
done

new=0 same=0 differ=0
for f in $(cd "$stage" && find . -type f | sort); do
  f=${f#./}
  to="$data/$f"
  if [ ! -e "$to" ]; then
    [ -d "${to%/*}" ] || mkdir -p "${to%/*}"
    mv "$stage/$f" "$to"
    new=$((new + 1))
  elif cmp -s "$stage/$f" "$to"; then
    same=$((same + 1))
  else
    echo "kept $to, which is not what the backup holds" >&2
    differ=$((differ + 1))
  fi
done
echo "restored $new file(s), $same already there, $differ kept that differ"
[ "$differ" -eq 0 ] || exit 3
