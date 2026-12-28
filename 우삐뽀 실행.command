#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
python3 local_server.py --open
if [[ $? != 0 && -t 0 ]]; then read -r "?실행 오류를 확인하고 엔터를 누르세요. "; fi
