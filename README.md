# Cube Count 3D

משחק ספירת קוביות באנגלית, לטלפון ולמחשב. מסובבים את המבנה ובוחרים אחת מארבע תשובות. המשחק מגיע עם ארבע רמות קושי וכל קובצי התצוגה כלולים במאגר.

## פרסום ב־GitHub Pages

בהגדרות המאגר פותחים **Settings → Pages**. תחת **Build and deployment** בוחרים **Deploy from a branch**, מסמנים את הענף `gh-pages` ואת התיקייה `/(root)` ושומרים. אחרי השלמת הפריסה אפשר לפתוח את המשחק דרך **Visit site**. קוד המקור נמצא ב־`main`. לפרסום עדכון ממזגים את השינויים מ־`main` אל `gh-pages`; כך גם נשמר קובץ הדומיין ש־GitHub יוצר בענף הפרסום.

## חיבור דומיין

1. בשדה **Custom domain** בהגדרות Pages מזינים את שם הדומיין שבבעלותכם ושומרים.
2. עבור תת־דומיין, למשל `play.example.com`, מגדירים אצל ספק ה־DNS רשומת `CNAME` בשם `play` המצביעה אל `simonh68.github.io`. עבור דומיין ראשי, למשל `example.com`, משתמשים בהוראות GitHub לרישום דומיין ראשי. [הוראות GitHub לחיבור דומיין](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)
3. כשבדיקת הדומיין הושלמה והתעודה זמינה, מסמנים **Enforce HTTPS**.
4. כדי שדיווחי השימוש והלחצן **I liked this game** יפעלו גם בדומיין החדש, מאשרים את המקור המדויק שלו (למשל `https://play.example.com`) ברשימת המקורות המורשים של שירות הדוחות ב־English for Noar ובודקים את הקבלה בדוח המשחק.

## דוח השימוש של המשחק

דוח המשחק נמצא בתוך [דוחות השימוש של English for Noar](https://englishfornoar.co.il/reports?days=7#cube-engagement). אפשר להעתיק את הסיכום והטבלאות או לייצא אותם ל־CSV. הדוח כולל פעילות לפי רמת קושי, זמן פעיל וחזרה ביום 1 וביום 7. המשחק שולח לשרת הפרויקט מזהה דפדפן אקראי ייעודי למשחק, לצד מזהה ביקור זמני חדש בכל כניסה. כתובת אחסון, דפדפן או מכשיר אחרים נספרים בנפרד. [מדיניות הפרטיות](https://englishfornoar.co.il/privacy/)

## בדיקה מקומית

להפעלת המשחק מהמחשב אפשר להריץ `python3 -m http.server 8000` משורש המאגר ולפתוח `http://localhost:8000/`. בדיקת מחולל החידות פועלת בעזרת Node.js 22.12 ומעלה עם `node --test tests/cube-count-choices.test.mjs`.

רישיון ספריית Three.js כלול בקובץ [three-LICENSE.txt](./three-LICENSE.txt).
