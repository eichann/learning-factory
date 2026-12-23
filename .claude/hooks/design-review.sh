#!/usr/bin/env bash
# 設計の全体点検（Stop フック）。前に点検した所から、コードが一定以上変わっていたら、終える前に点検させる。
# 機械で決まる決まり（構造の試験など）は編集のたびのフックが止める。ここは機械で決まらない「全体感」を見る。
#   使い方（settings.json）：design-review.sh <見るフォルダ...>
#   点検を終えたら：design-review.sh --done <見るフォルダ...>
# 観点は docs/DESIGN-CHECK.md（正）。基準は git の木（tree）で持ち、参照（refs/design-review/base）で gc から守る。
# 途中でコミットしても点検は逃げない。基準は作業ツリー（git の置き場）ごとに1つで、同時のセッションは共有する。
set -uo pipefail
cd "${CLAUDE_PROJECT_DIR:-$(pwd)}" || exit 0
done=0; [ "${1:-}" = "--done" ] && { done=1; shift; }
paths=(); for p in "$@"; do [ -e "$p" ] && paths+=("$p"); done
[ ${#paths[@]} -gt 0 ] || exit 0
input=""; [ $done = 1 ] || input=$(cat)
case "$input" in *'"stop_hook_active":true'*|*'"stop_hook_active": true'*) exit 0 ;; esac
gitdir=$(git rev-parse --absolute-git-dir 2>/dev/null) || exit 0
ref=refs/design-review/base
idx=$(mktemp "$gitdir/design-review.index.XXXXXX") || exit 0
trap 'rm -f "$idx" "$idx.lock"' EXIT
if [ -f "$gitdir/index" ]; then cp "$gitdir/index" "$idx"; else rm -f "$idx"; fi
if ! GIT_INDEX_FILE="$idx" git add -A -- "${paths[@]}"; then echo "設計の点検：変更を数えられませんでした（git add が失敗）" >&2; exit 0; fi
cur=$(GIT_INDEX_FILE="$idx" git write-tree)
empty=$(git hash-object -t tree /dev/null)
save() { git update-ref "$ref" "$(git commit-tree "$1" -m design-review)"; }
if [ $done = 1 ]; then save "$cur"; echo "設計の点検を記録しました（${cur}）"; exit 0; fi
if ! base=$(git rev-parse -q --verify "$ref^{tree}"); then
  # 初めては、今の HEAD（コミットが無ければ空）を基準にする。まだコミットしていない変更は数に入る
  base=$(git rev-parse -q --verify 'HEAD^{tree}' || echo "$empty"); save "$base"
fi
if ! stat=$(git diff --numstat "$base" "$cur" -- "${paths[@]}"); then echo "設計の点検：基準と比べられませんでした（${base}）" >&2; exit 2; fi
lines=$(printf '%s\n' "$stat" | awk '{s+=$1+$2} END {print s+0}')
[ "$lines" -lt "${DESIGN_REVIEW_LINES:-40}" ] && exit 0
files=$(git -c core.quotePath=false diff --name-only "$base" "$cur" -- "${paths[@]}" | head -15 | tr '\n' ' ')
args=$(printf '%q ' "${paths[@]}")
cat >&2 <<MSG
設計の全体点検がまだです（前の点検から ${lines} 行変わった：${files}）。
終える前に、次をしてください：
1. 新しいサブエージェントに、docs/DESIGN-CHECK.md と差分（git diff ${base} ${cur} -- ${args}）だけを渡し、観点ごとに点検させる（自分の結論は渡さない）
2. [必須] は直す。[推奨] は直すか、直さない理由を本人への報告に1行で書く
3. 直し終えたら .claude/hooks/design-review.sh --done ${args}を実行して記録する
MSG
exit 2
