#!/bin/sh
# AIRA plugin manager
DIR="${PLUGIN_DIR:-/root/vex.__.vex}"
mkdir -p "$DIR"

fail() { echo "$1"; exit 1; }
valid() { case "$1" in ""|.*|*[!A-Za-z0-9._-]*) return 1;; esac; }
need() { valid "$1" && [ -d "$DIR/$1" ] || fail "Plugin nahi mila: $1"; }

show() { # naam
    printf 'Plugin ka naam: %s\nFolder: %s\nFiles: %s\n' "$1" "$DIR/$1" "$(ls "$DIR/$1" | tr '\n' ' ')"
    [ -f "$DIR/$1/plugin.json" ] && printf 'plugin.json: %s\n' "$(cat "$DIR/$1/plugin.json")"
    if [ -f "$DIR/$1/main.py" ] || [ -f "$DIR/$1/main.sh" ]; then echo "Chalane ke liye: plugin run $1"
    else echo "Code: abhi nahi hai (sirf jankari)"; fi
    printf '\nREADME:\n'
    cat "$DIR/$1/README.md" 2>/dev/null || echo "README nahi hai."
}

add() { # folder naam
    valid "$2" || { echo "Galat naam, skip: $2"; return; }
    [ -e "$DIR/$2" ] && { echo "Pehle se hai: $2 (pehle 'plugin remove $2')"; return; }
    cp -R "$1" "$DIR/$2" && rm -rf "$DIR/$2/.git" && echo "Install hua: $2"
}

case "$1" in
install)
    case "$2" in https://github.com/*/*) ;; *) fail "Use: plugin install https://github.com/user/repo";; esac
    command -v git >/dev/null || fail "Pehle chalao: pkg install git"
    tmp=$(mktemp -d)
    trap 'rm -rf "$tmp"' EXIT
    git clone -q --depth 1 "$2" "$tmp/repo" || fail "Clone fail ho gaya"
    if [ -f "$tmp/repo/plugin.json" ]; then
        name=$(basename "${2%/}" .git)
        add "$tmp/repo" "$name"
    else
        found=0
        for p in "$tmp/repo"/*/; do
            [ -f "$p/plugin.json" ] && { add "${p%/}" "$(basename "$p")"; found=1; }
        done
        [ $found = 1 ] || fail "Is repo mein plugin.json nahi hai"
    fi
    ;;
list)
    ls -1 "$DIR" | grep . || echo "Koi plugin installed nahi hai."
    ;;
info)
    need "$2"; show "$2"
    ;;
remove)
    need "$2"; rm -rf "${DIR:?}/$2" && echo "Hata diya: $2"
    ;;
run)
    need "$2"; p="$DIR/$2"; shift 2; cd "$p" || exit 1
    if [ -f main.py ]; then
        command -v python3 >/dev/null || fail "Pehle chalao: pkg install python3"
        exec python3 main.py "$@"
    elif [ -f main.sh ]; then exec sh main.sh "$@"
    else fail "main.py ya main.sh nahi hai"; fi
    ;;
demo)
    mkdir -p "$DIR/hello"
    echo '{"name":"hello","description":"Test plugin"}' > "$DIR/hello/plugin.json"
    printf '# hello\nYe test plugin hai. Ye user ko namaste bolta hai.\nChalane ke liye: plugin run hello\n' > "$DIR/hello/README.md"
    echo 'print("Namaste! hello plugin chal raha hai.")' > "$DIR/hello/main.py"
    echo "Demo plugin 'hello' ban gaya."
    ;;
search)
    shift
    best=0; hits=""
    for p in "$DIR"/*/; do
        [ -d "$p" ] || continue
        score=0
        for k in "$@"; do
            { basename "$p"; cat "$p/README.md" "$p/plugin.json" 2>/dev/null; } | grep -qiE -- "$k" && score=$((score+1))
        done
        if [ $score -gt $best ]; then best=$score; hits="$(basename "$p")"
        elif [ $score -gt 0 ] && [ $score -eq $best ]; then hits="$hits $(basename "$p")"; fi
    done
    [ $best -gt 0 ] || fail "Aisa koi plugin installed nahi hai."
    echo "Match: $best/$#"
    for n in $hits; do
        echo
        show "$n"
    done
    ;;
context)
    for p in "$DIR"/*/; do
        [ -d "$p" ] || continue
        echo "Plugin: $(basename "$p")"
        head -c 700 "$p/README.md" 2>/dev/null
        echo
    done
    ;;
*)
    echo "plugin install <github-link> | list | info <naam> | run <naam> | remove <naam> | demo"
    ;;
esac
