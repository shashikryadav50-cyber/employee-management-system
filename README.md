cd "C:\Users\shash\Desktop\projects\EMS"

Write-Host "`n--- POSSIBLE SECRET FILES ---"

git grep --cached -Il -E "mongodb\+srv://|-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----|eyJ[a-zA-Z0-9_-]{20,}\." -- .

Write-Host "`n--- STAGED FILE SUMMARY ---"

git diff --cached --stat