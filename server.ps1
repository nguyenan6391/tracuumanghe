$port = 8080
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")
$listener.Start()

Write-Host "Server dang chay tai http://localhost:$port/"
Write-Host "Nhan Ctrl+C de tat Server."

Start-Process "http://localhost:$port/index.html"

$mimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".css"  = "text/css"
    ".js"   = "application/javascript; charset=utf-8"
    ".json" = "application/json"
    ".xlsx" = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
}

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response
        
        $path = $request.Url.AbsolutePath
        if ($path -eq "/") { $path = "/index.html" }
        
        if ($request.HttpMethod -eq "POST" -and $path -eq "/api/saveExcel") {
            try {
                $dataType = $request.QueryString["type"]
                if ($null -eq $dataType -or $dataType -eq "") {
                    $dataType = "nghe"
                }

                $fileName = if ($dataType -eq "nganh") { "data-manganh.xlsx" } else { "data-manghe.xlsx" }
                $filePath = Join-Path -Path $PWD -ChildPath $fileName

                $reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
                $b64 = $reader.ReadToEnd()
                $reader.Close()
                
                try {
                    $bytes = [Convert]::FromBase64String($b64)
                    [System.IO.File]::WriteAllBytes($filePath, $bytes)
                    
                    $response.StatusCode = 200
                    $response.ContentType = "application/json"
                    $buf = [System.Text.Encoding]::UTF8.GetBytes('{"success":true}')
                } catch {
                    $response.StatusCode = 400
                    $response.ContentType = "application/json"
                    $buf = [System.Text.Encoding]::UTF8.GetBytes('{"success":false, "error": "Khong the luu file Excel!"}')
                }
                
                $response.ContentLength64 = $buf.Length
                $response.OutputStream.Write($buf, 0, $buf.Length)
            } catch {
                $response.StatusCode = 500
            } finally {
                $response.Close()
            }
        } elseif ($request.HttpMethod -eq "POST" -and $path -eq "/api/saveAbbreviations") {
            try {
                $reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
                $jsonData = $reader.ReadToEnd()
                $reader.Close()

                $filePath = Join-Path -Path $PWD -ChildPath "tu_viet_tat.js"
                
                $jsContent = "/** TU DIEN VIET TAT - TU DONG CAP NHAT **/" + [Environment]::NewLine
                $jsContent += "var DICTIONARY = " + $jsonData + ";"
                
                [System.IO.File]::WriteAllText($filePath, $jsContent, [System.Text.Encoding]::UTF8)

                $response.StatusCode = 200
                $response.ContentType = "application/json"
                $buf = [System.Text.Encoding]::UTF8.GetBytes('{"success":true}')
                $response.ContentLength64 = $buf.Length
                $response.OutputStream.Write($buf, 0, $buf.Length)
            } catch {
                $response.StatusCode = 500
            } finally {
                $response.Close()
            }
        } elseif ($request.HttpMethod -eq "POST" -and $path -eq "/api/saveCustomData") {
            try {
                $reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
                $jsonData = $reader.ReadToEnd()
                $reader.Close()

                $filePath = Join-Path -Path $PWD -ChildPath "custom_data.js"
                
                $jsContent = "/** CUSTOM TRAINING DATA **/" + [Environment]::NewLine
                $jsContent += "var CUSTOM_HISTORY = " + $jsonData + ";"
                
                [System.IO.File]::WriteAllText($filePath, $jsContent, [System.Text.Encoding]::UTF8)

                $response.StatusCode = 200
                $response.ContentType = "application/json"
                $buf = [System.Text.Encoding]::UTF8.GetBytes('{"success":true}')
                $response.ContentLength64 = $buf.Length
                $response.OutputStream.Write($buf, 0, $buf.Length)
            } catch {
                $response.StatusCode = 500
            } finally {
                $response.Close()
            }
        } elseif ($request.HttpMethod -eq "POST" -and $path -eq "/api/history") {
            try {
                $reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
                $jsonBody = $reader.ReadToEnd()
                $reader.Close()

                $histFile = Join-Path -Path $PWD -ChildPath "history.json"

                if (Test-Path $histFile) {
                    $existing = Get-Content $histFile -Raw -Encoding UTF8 | ConvertFrom-Json
                    if (-not $existing) { $existing = @() }
                    $arr = [System.Collections.Generic.List[object]]$existing
                } else {
                    $arr = [System.Collections.Generic.List[object]]::new()
                }

                $newEntry = $jsonBody | ConvertFrom-Json
                $newEntry | Add-Member -NotePropertyName "timestamp" -NotePropertyValue (Get-Date -Format "yyyy-MM-dd HH:mm:ss") -Force
                $arr.Add($newEntry)

                $arr | ConvertTo-Json -Depth 5 | Set-Content -Path $histFile -Encoding UTF8

                $response.StatusCode = 200
                $response.ContentType = "application/json"
                $buf = [System.Text.Encoding]::UTF8.GetBytes('{"success":true}')
                $response.ContentLength64 = $buf.Length
                $response.OutputStream.Write($buf, 0, $buf.Length)
            } catch {
                $response.StatusCode = 500
            } finally {
                $response.Close()
            }
        } elseif ($request.HttpMethod -eq "GET") {
            $cleanPath = $path.TrimStart('/').Replace('..', '')
            $filePath = Join-Path -Path $PWD -ChildPath $cleanPath
            
            if (Test-Path $filePath -PathType Leaf) {
                $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
                if ($mimeTypes.ContainsKey($ext)) {
                    $response.ContentType = $mimeTypes[$ext]
                } else {
                    $response.ContentType = "application/octet-stream"
                }
                
                try {
                    $bytes = [System.IO.File]::ReadAllBytes($filePath)
                    $response.ContentLength64 = $bytes.Length
                    $response.OutputStream.Write($bytes, 0, $bytes.Length)
                    $response.StatusCode = 200
                } catch {
                    $response.StatusCode = 500
                }
            } else {
                $response.StatusCode = 404
            }
            $response.Close()
        } else {
            $response.StatusCode = 405
            $response.Close()
        }
    }
} catch {
    Write-Host "Server stopped."
} finally {
    $listener.Stop()
    $listener.Close()
}
