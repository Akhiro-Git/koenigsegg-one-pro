# The driving simulator

The source of the page `public/hyper.html` and the files `public/real/hyper.js` and `hyper.css`. It has its own `package.json`, because it uses a newer three.js than the website.

    npm install
    npm run build

The finished files are then in `dist-real`. Copy `hyper.html` to `public` and the contents of `real` to `public/real`. Pictures and shapes are in `public/hyper`; the lighter ones for phones, and for computers on Low, are in `public/hyper/phone`.
