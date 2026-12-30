param(
    [string]$WorkbookPath,
    [string]$OutputPath = (Join-Path $PSScriptRoot '../public/vegetable-data.json'),
    [string]$PublishedUrl
)

$ErrorActionPreference = 'Stop'
$surveyUrl = [uri]'https://www.maff.go.jp/j/zyukyu/anpo/kouri/k_yasai/h22index.html'
$workbookPattern = '^/j/zyukyu/anpo/kouri/k_yasai/attach/xls/h22index-\d+\.xlsx$'
$items = @('キャベツ', 'ねぎ', 'レタス', 'ばれいしょ', 'たまねぎ', 'きゅうり', 'トマト', 'にんじん', 'はくさい', 'だいこん')
$firstWeek = '2024-01-08'
$seedPath = Join-Path $PSScriptRoot '../public/vegetable-data.json'

function Read-WorkbookXml($archive, $entryName) {
    $entry = $archive.GetEntry($entryName)
    if ($null -eq $entry) { throw "Missing workbook entry: $entryName" }
    $reader = [IO.StreamReader]::new($entry.Open())
    try { [xml]$reader.ReadToEnd() } finally { $reader.Dispose() }
}

function Read-Worksheet($archive, $name, $strings) {
    $sheet = Read-WorkbookXml $archive $name
    $weeks = [ordered]@{}
    foreach ($row in $sheet.worksheet.sheetData.row) {
        $cells = @{}
        foreach ($cell in $row.c) {
            $column = $cell.r -replace '\d+$', ''
            $cells[$column] = if ($cell.t -eq 's') { $strings[[int]$cell.v] } else { $cell.v }
        }
        $columns = 'B','C','D','E','F','G','H','I','J','K'
        if ($row.r -eq '2' -and (($columns | ForEach-Object { $cells[$_] }) -join ',') -ne ($items -join ',')) {
            throw "Unexpected vegetable columns in $name"
        }
        if ($cells.A -notmatch '^令和([0-9]+)年([0-9]+)月([0-9]+)日の週') { continue }
        $date = [datetime]::new((2018 + [int]$Matches[1]), [int]$Matches[2], [int]$Matches[3])
        $week = $date.ToString('yyyy-MM-dd')
        if ($week -lt $firstWeek) { continue }
        $values = foreach ($column in $columns) {
            $value = $cells[$column]
            if ([string]::IsNullOrWhiteSpace($value) -or $value -eq '-') {
                $null
                continue
            }
            $number = 0.0
            if (-not [double]::TryParse($value, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$number) -or
                -not [double]::IsFinite($number) -or $number -le 0) {
                throw "Invalid numeric value in $name at ${column}$($row.r)"
            }
            $number
        }
        $weeks.Add($week, @($values))
    }
    return ,$weeks
}

function Assert-History($baseline, $prices) {
    if (($baseline.items -join ',') -ne ($items -join ',') -or $baseline.weeks.Count -eq 0) {
        throw 'The previous dataset could not be verified.'
    }
    foreach ($record in $baseline.weeks) {
        if (-not $prices.Contains($record.date)) { throw "The workbook omits known survey week $($record.date)." }
        for ($i = 0; $i -lt $items.Count; $i++) {
            if ($null -ne $record.prices[$i] -and $null -eq $prices[$record.date][$i]) {
                throw "The workbook omits a previously published price for $($record.date), $($items[$i])."
            }
        }
    }
}

$sourceWorkbook = $null
try {
    if (-not $WorkbookPath) {
        $page = Invoke-WebRequest -Uri $surveyUrl -TimeoutSec 30 -MaximumRedirection 0
        $links = @($page.Links | Where-Object { $_.outerHTML -match '価格推移データのバックアップ' })
        if ($links.Count -ne 1) { throw 'Expected one price history workbook link on the official survey page.' }
        $sourceWorkbook = [uri]::new($surveyUrl, [Net.WebUtility]::HtmlDecode($links[0].href))
        if ($sourceWorkbook.Scheme -ne 'https' -or $sourceWorkbook.Authority -ne $surveyUrl.Authority -or
            $sourceWorkbook.AbsolutePath -notmatch $workbookPattern) {
            throw "Unexpected workbook location: $sourceWorkbook"
        }
        $temporaryWorkbook = [IO.Path]::GetTempFileName()
        Invoke-WebRequest -Uri $sourceWorkbook -OutFile $temporaryWorkbook -TimeoutSec 30 -MaximumRedirection 0
        $WorkbookPath = $temporaryWorkbook
    }
    $archive = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $WorkbookPath).Path)
    try {
        $strings = @((Read-WorkbookXml $archive 'xl/sharedStrings.xml').sst.si | ForEach-Object { $_.InnerText })
        $sheets = (Read-WorkbookXml $archive 'xl/workbook.xml').workbook.sheets.sheet
        if (($sheets.name -join ',') -ne '価格,前週比,平年比') { throw 'Unexpected workbook sheets.' }
        $relationships = (Read-WorkbookXml $archive 'xl/_rels/workbook.xml.rels').Relationships.Relationship
        $tables = foreach ($sheet in $sheets) {
            $sheetId = $sheet.GetAttribute('id', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships')
            $target = ($relationships | Where-Object Id -eq $sheetId).Target
            if ($target -notmatch '^worksheets/sheet\d+\.xml$') { throw "Unexpected workbook sheet location: $target" }
            Read-Worksheet $archive "xl/$target" $strings
        }
    } finally {
        $archive.Dispose()
    }
    $prices, $previous, $normal = $tables
    $dates = @($prices.Keys | Sort-Object)
    if ($dates.Count -eq 0 -or (($previous.Keys | Sort-Object) -join ',') -ne ($dates -join ',') -or
        (($normal.Keys | Sort-Object) -join ',') -ne ($dates -join ',')) { throw 'The survey weeks differ between worksheets.' }
    $seed = Get-Content -LiteralPath $seedPath -Raw | ConvertFrom-Json
    Assert-History $seed $prices
    if ($PublishedUrl) {
        $published = Invoke-WebRequest -Uri $PublishedUrl -TimeoutSec 30 -SkipHttpErrorCheck -MaximumRedirection 0
        if ($published.StatusCode -eq 200) {
            Assert-History ($published.Content | ConvertFrom-Json) $prices
        } elseif ($published.StatusCode -ne 404) {
            throw "Could not verify the deployed dataset: HTTP $($published.StatusCode)"
        }
    }
    $weeks = foreach ($date in $dates) {
        $priceArray = $prices[$date]
        if (@($priceArray | Where-Object { $null -ne $_ }).Count -eq 0 -or
            @($priceArray | Where-Object { $null -ne $_ -and $_ % 1 -ne 0 }).Count -gt 0) {
            throw "Missing or invalid whole-yen prices for $date."
        }
        for ($i = 0; $i -lt $items.Count; $i++) {
            if ($null -eq $priceArray[$i] -and ($null -ne $previous[$date][$i] -or $null -ne $normal[$date][$i])) {
                throw "Comparison data without a price for $date, $($items[$i])."
            }
        }
        [ordered]@{ date = $date; prices = $priceArray; previous = $previous[$date]; normal = $normal[$date] }
    }

    $result = [ordered]@{ items = $items; weeks = @($weeks) }
    if ($sourceWorkbook) { $result['sourceWorkbook'] = $sourceWorkbook.AbsoluteUri }
    $destination = [IO.Path]::GetFullPath($OutputPath, (Get-Location).Path)
    $pendingOutput = Join-Path ([IO.Path]::GetDirectoryName($destination)) ([IO.Path]::GetRandomFileName())
    $result | ConvertTo-Json -Depth 5 -Compress | Set-Content -LiteralPath $pendingOutput -Encoding utf8NoBOM
    [IO.File]::Move($pendingOutput, $destination, $true)
    Write-Output "Validated $($dates.Count) survey weeks through $($dates[-1])."
} finally {
    foreach ($path in @($temporaryWorkbook, $pendingOutput)) {
        if ($path -and (Test-Path -LiteralPath $path)) { Remove-Item -LiteralPath $path }
    }
}
