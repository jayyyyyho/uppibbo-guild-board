#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ $# == 0 && -t 0 ]]; then
  echo "운영진의 수집 결과 파일을 이 창으로 끌어다 놓고 엔터를 누르세요."
  read -r "answer?그냥 엔터를 누르면 홈페이지 폴더의 data.json을 확인해요. " || exit 1
  if [[ -n "$answer" ]]; then
    answer="${answer% }"
    set -- "${(Q)answer}"
  fi
fi
python3 score_sync.py --confirm "$@"
rc=$?
if [[ -t 0 ]]; then read -r "?종료하려면 엔터를 누르세요. "; fi
exit $rc
