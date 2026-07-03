# 무결달력 JSON -> 웹앱용 cal_<year>.js 생성기
# 사용: .\_gen_cal.ps1 -Year 2027  (06_<Year>_무결달력 폴더 필요)
param([int]$Year = 2027)
$web = "C:\Users\rihoo\projects\diary-check"
$src = "Z:\rihoon1\자동화\[AI페어워크]날짜바꾸기\06_${Year}_무결달력"
$cal = Get-Content -LiteralPath "$src\${Year}_calendar_data.json" -Encoding UTF8 -Raw | ConvertFrom-Json
$lun = Get-Content -LiteralPath "$src\${Year}_lunar_daily.json" -Encoding UTF8 -Raw | ConvertFrom-Json
$from = [datetime]"$($Year-1)-09-01"; $to = [datetime]"$($Year+1)-01-31"
$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine("// $Year 무결달력 (자동 생성: _gen_cal.ps1) — 절대 기준 데이터")
[void]$sb.AppendLine("window.MOOGYUL = window.MOOGYUL || {};")
[void]$sb.AppendLine("window.MOOGYUL[$Year] = { cal: {")
$d = $from; $first = $true
while ($d -le $to) {
  $key = $d.ToString("yyyy-MM-dd"); $v = $cal.$key
  if ($v) {
    $items = @(); $hitems = @()
    foreach ($it in $v.items) { if ($it.text -and $it.text.Trim() -ne "") {
      $txt = '"' + $it.text.Replace('"','\"') + '"'; $items += $txt
      if ($it.color -eq "holiday" -or $it.color -eq "mixed") { $hitems += $txt } } }
    $h = if ($v.is_holiday) { "1" } else { "0" }
    $comma = if ($first) { "" } else { "," }; $first = $false
    [void]$sb.AppendLine($comma + '"' + $key + '":{h:' + $h + ',it:[' + ($items -join ",") + '],ith:[' + ($hitems -join ",") + ']}')
  }
  $d = $d.AddDays(1)
}
[void]$sb.AppendLine("}, lun: {")
$lunMap = @{}
foreach ($p in $lun.PSObject.Properties) { $lunMap[$p.Name] = "$($p.Value.lm).$($p.Value.ld)" }
# 음X.1 앵커 보간으로 JSON 범위 밖 일별음력 채움
$anchors = @()
$d = $from
while ($d -le $to) {
  $key = $d.ToString("yyyy-MM-dd"); $v = $cal.$key
  if ($v) { foreach ($it in $v.items) { if ($it.text -match '^\(음(\d{1,2})\.1\)$') { $anchors += ,@($d, [int]$Matches[1]) } } }
  $d = $d.AddDays(1)
}
for ($a=0; $a -lt $anchors.Count; $a++) {
  $start = $anchors[$a][0]; $lm = $anchors[$a][1]
  $end = if ($a+1 -lt $anchors.Count) { $anchors[$a+1][0].AddDays(-1) } else { $start.AddDays(29) }
  $ld = 1; $d = $start
  while ($d -le $end -and $ld -le 30) {
    $key = $d.ToString("yyyy-MM-dd")
    if (-not $lunMap.ContainsKey($key)) { $lunMap[$key] = "$lm.$ld" }
    $d = $d.AddDays(1); $ld++
  }
}
$first = $true
foreach ($k in ($lunMap.Keys | Sort-Object)) {
  $comma = if ($first) { "" } else { "," }; $first = $false
  [void]$sb.AppendLine($comma + '"' + $k + '":"' + $lunMap[$k] + '"')
}
[void]$sb.AppendLine("} };")
[System.IO.File]::WriteAllText("$web\calendars\cal_$Year.js", $sb.ToString(), (New-Object System.Text.UTF8Encoding($false)))
Write-Host "calendars\cal_$Year.js 생성: $((Get-Item "$web\calendars\cal_$Year.js").Length) bytes / lun $($lunMap.Count)일"
