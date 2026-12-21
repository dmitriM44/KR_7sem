param([string]$OutputDirectory = $PSScriptRoot)
$ErrorActionPreference = 'Stop'
$word = New-Object -ComObject Word.Application
try {
    $word.Visible = $false
    $word.DisplayAlerts = 0
    $doc = $word.Documents.Open((Join-Path $OutputDirectory 'КР_ИП.docx'))
    $doc.Repaginate()
    $toc = $doc.TablesOfContents.Item(1)
    $toc.Update()
    foreach ($id in @(-20,-21)) {
        $style = $doc.Styles.Item($id)
        $style.Font.Name = 'Times New Roman'
        $style.Font.Size = 14
        $style.ParagraphFormat.LineSpacingRule = 1
        $style.ParagraphFormat.SpaceAfter = 0
        $style.ParagraphFormat.SpaceBefore = 0
    }
    $toc.Range.Font.Name = 'Times New Roman'
    $toc.Range.Font.Size = 14
    $toc.Range.ParagraphFormat.LineSpacingRule = 1
    $doc.Repaginate()
    $toc.UpdatePageNumbers()
    $doc.Repaginate()
    $doc.Save()
    $doc.ExportAsFixedFormat((Join-Path $OutputDirectory 'КР_ИП.pdf'),17)
    "Pages: " + $doc.ComputeStatistics(2)
    $doc.Close(0)
} finally { $word.Quit() }
