import urllib.request
import re
import os

url = "https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap"
headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
req = urllib.request.Request(url, headers=headers)
response = urllib.request.urlopen(req)
css_content = response.read().decode('utf-8')

urls = set(re.findall(r'url\((https://[^)]+\.woff2)\)', css_content))

os.makedirs('fonts', exist_ok=True)
for i, u in enumerate(urls):
    filename = f"inter_{i}.woff2"
    urllib.request.urlretrieve(u, os.path.join('fonts', filename))
    css_content = css_content.replace(u, filename)

with open('fonts/inter.css', 'w', encoding='utf-8') as f:
    f.write(css_content)

print("Downloaded fonts successfully.")
