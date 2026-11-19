@echo off
rem ====================================================================
rem build-report-cloud.bat
rem Compila o relatório LaTeX de Sistemas de Computação na Cloud e gera o PDF (docs\relatorio-cloud.pdf).
rem Corre o LaTeX num contentor Docker (imagem texlive/texlive), por isso não é preciso instalar o LaTeX.
rem Na primeira vez descarrega a imagem (cerca de 9 GB), nas seguintes usa a que já está guardada.
rem Para outro relatório, copiar este ficheiro e trocar a pasta (docs), o ficheiro principal e o nome do PDF.
rem
rem Exemplo de uso:
rem     Compila o relatório da Cloud.
rem     - scripts\build-report-cloud.bat
rem
rem @updatedAt  16-11-2026
rem ====================================================================


setlocal

set LATEX_DIR=%~dp0..\docs\latex

if not exist "%LATEX_DIR%\main.tex" (
    echo Nao existe %LATEX_DIR%\main.tex
    exit /b 1
)

where docker >nul 2>nul
if errorlevel 1 (
    echo O Docker nao esta instalado ou nao esta no PATH.
    exit /b 1
)

rem entra na pasta do relatório para o Docker montar um caminho simples
pushd "%LATEX_DIR%"

echo A compilar o relatorio da Cloud (a primeira vez demora, por causa da imagem)...

rem o latexmk corre o pdflatex e o biber (referências em APA 7, com o biblatex) as vezes que forem precisas
rem os ficheiros intermédios ficam em build\
docker run --rm -v "%CD%:/work" -w /work texlive/texlive:latest latexmk -pdf -interaction=nonstopmode -file-line-error -outdir=build main.tex
set RESULT=%ERRORLEVEL%

if exist "build\main.pdf" (
    copy /y "build\main.pdf" "..\relatorio-cloud.pdf" >nul
    echo.
    echo PDF gerado: docs\relatorio-cloud.pdf
)

if not "%RESULT%"=="0" (
    echo.
    echo O LaTeX terminou com erros. Ver o ficheiro docs\latex\build\main.log
)

popd

rem com duplo clique a janela fecharia logo, por isso espera por uma tecla
echo.
pause

endlocal & exit /b %RESULT%
