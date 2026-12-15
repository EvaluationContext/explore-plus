# Opens the workbooks written by scripts/excel-workbooks.mts in Excel, without refreshing them, and reports
# whether Excel accepts each one as it is and reads the query back unchanged. Needs Excel on this machine.
# Nothing is sent to a model: a refresh needs a sign-in, so that part is checked by hand.
#
#   npx tsx scripts/excel-workbooks.mts <folder>
#   powershell -File scripts/excel-open-check.ps1 -Folder <folder>
param([Parameter(Mandatory)][string]$Folder)
$ErrorActionPreference = "Stop"
$expected = [IO.File]::ReadAllText((Join-Path $Folder "expected-command.txt"))
$failed = $false
$before = @(Get-Process EXCEL -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
$excel = New-Object -ComObject Excel.Application
$started = @(Get-Process EXCEL -ErrorAction SilentlyContinue | Where-Object { $before -notcontains $_.Id } | ForEach-Object { $_.Id })
try {
    $excel.Visible = $false
    $excel.DisplayAlerts = $false
    foreach ($name in "linked", "linked-pane", "pivot") {
        try {
            # Excel refuses a workbook it would have to repair when it is opened this way.
            $workbook = $excel.Workbooks.Open((Join-Path $Folder "$name.xlsx"), 0, $true)
        } catch {
            Write-Output "${name}: Excel did not open it as it is: $($_.Exception.Message)"
            $failed = $true
            continue
        }
        $sheet = $workbook.Worksheets.Item(1)
        $connection = $workbook.Connections.Item(1).OLEDBConnection
        $command = [string]::Join("", @($connection.CommandText))
        if ($name -ne "pivot") {
            $refreshOnOpen = $sheet.ListObjects.Count -eq 1 -and $sheet.ListObjects.Item(1).QueryTable.RefreshOnFileOpen
            $background = $sheet.ListObjects.Count -ne 1 -or $sheet.ListObjects.Item(1).QueryTable.BackgroundQuery
            # The part Excel's Power BI pane keeps for a connected table: there for the pane's workbook only.
            $paneParts = $workbook.CustomXMLParts.SelectByNamespace("http://schemas.microsoft.com/office/powerbi/live-tables").Count
            $paneOk = $paneParts -eq $(if ($name -eq "linked-pane") { 1 } else { 0 })
            $ok = $sheet.ListObjects.Count -eq 1 -and $connection.CommandType -eq 4 -and $command -eq $expected -and $refreshOnOpen -and -not $background -and $paneOk
            Write-Output "${name}: opened; tables=$($sheet.ListObjects.Count) commandType=$($connection.CommandType) queryUnchanged=$($command -eq $expected) refreshOnOpen=$refreshOnOpen backgroundRefresh=$background paneParts=$paneParts"
        } else {
            $ok = $sheet.PivotTables().Count -eq 1 -and $connection.CommandType -eq 1 -and $command -eq "Model" -and $connection.RefreshOnFileOpen
            Write-Output "pivot: opened; pivotTables=$($sheet.PivotTables().Count) commandType=$($connection.CommandType) command=$command refreshOnOpen=$($connection.RefreshOnFileOpen)"
        }
        if (-not $ok) { $failed = $true }
        $workbook.Close($false)
    }
} finally {
    try { $excel.Quit() } catch {}
    [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel)
    Start-Sleep -Milliseconds 800
    # Only the Excel this script started, in case it is left behind.
    foreach ($id in $started) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
}
if ($failed) { Write-Output "FAILED"; exit 1 }
Write-Output "OK"
