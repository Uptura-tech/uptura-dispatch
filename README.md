# Uptura Dispatch

The website for dispatch.uptura.net. Plain HTML, CSS and JavaScript. There is no build step.

* `public/index.html` is the front page and the sign up page (`#sign-up`)
* `public/scene.js` is the 3D truck, highway, price section truck and sign up strip
* `public/three.min.js` is three.js r160, kept here so nothing loads from outside
* `public/404.html`, `og.jpg`, `favicon.svg`, `robots.txt`, `sitemap.xml` and `llms.txt` are the usual site files
* `vercel.json` sets the output folder and headers

## Before launch

Search engines are blocked on purpose. To open the site to Google:

1. In `vercel.json`, delete the `X-Robots-Tag` header.
2. In `public/index.html`, change the robots tag to `index,follow,max-image-preview:large`.

Still to do: connect the forms to the CRM, replace the example loads, add the dispatch section to the privacy policy, set up the Stripe card page and swap the temporary icon for the logo.
