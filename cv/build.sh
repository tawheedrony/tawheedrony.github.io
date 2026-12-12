#!/bin/sh
# Compile cv/resume.tex to assets/pdf/TawheedIslam_Resume.pdf inside Docker (no local TeX needed).
set -e
cd "$(dirname "$0")/.."
docker run --rm -v "$PWD":/work -w /work/cv texlive/texlive:latest-minimal sh -c '
  tlmgr install collection-latex collection-latexrecommended lato fontaxes figureversions mweights xkeyval titlesec enumitem >/tmp/tlmgr.log 2>&1 || { tail -20 /tmp/tlmgr.log; exit 1; }
  tlmgr path add >/dev/null 2>&1
  pdflatex -interaction=nonstopmode -halt-on-error -output-directory=/tmp resume.tex >/tmp/build.log || { tail -40 /tmp/build.log; exit 1; }
  cp /tmp/resume.pdf /work/assets/pdf/TawheedIslam_Resume.pdf'
echo "Built assets/pdf/TawheedIslam_Resume.pdf"
