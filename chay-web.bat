@echo off
chcp 65001 >nul
title Thi dua ne nep - may chu
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Chua cai Node.js. Hay tai ban LTS tai https://nodejs.org roi cai dat, sau do bam lai file nay.
  echo.
  pause
  exit /b 1
)
node -e "process.exit(Number(process.versions.node.split('.')[0])>=22?0:1)"
if errorlevel 1 (
  echo.
  echo  Node.js hien tai qua cu. Can ban 22 tro len. Tai ban LTS moi tai https://nodejs.org
  echo.
  pause
  exit /b 1
)
echo.
echo  Dang khoi dong may chu thi dua... (dong cua so nay la tat web. May chu tu bat lai khi co cap nhat, KHONG can dong/mo lai)
echo  Mo trinh duyet vao dia chi hien ben duoi. Lan dau: mat khau admin nam trong thu muc du-lieu.
echo.
node chay-may-chu.js
pause
