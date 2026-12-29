# SarkariResultsNow: MongoDB se TiDB copy

Ye script test series aur user data MongoDB se aapke TiDB (instance "sarkariresultsnow", Singapore, free Starter) me copy karti hai, aur end me har table ka count MongoDB se milati hai. MongoDB me kuch nahi badalta, live site MongoDB par hi chalti rahegi.

Kya copy hota hai:
- quizcategories -> quiz_categories + quiz_subcategories
- quizzes -> quizzes
- questions -> questions (test me question ka order bhi, `position`)
- quizattempts -> quiz_attempts
- authusers (Google/email login) -> auth_users
- users (purane mobile login) -> mobile_users
- pushsubscriptions -> push_subscriptions
- admins -> admins (abhi khali hai)

Jo field kisi column me nahi aata, wo `extra` JSON column me jaata hai, to kuch chhootta nahi.

## Chalane ka tarika (aapke computer par, Node 18+)

1. Ye folder download karke kholiye, terminal me: `npm install`
2. `.env.example` ko copy karke `.env` banaiye, aur dono line khud bhariye:
   - `MONGODB_URI`: Vercel > jobsplatform > Settings > Environment Variables wali value
   - `TIDB_URL`: TiDB Cloud > sarkariresultsnow > Connect > "Generate Password" > connection string (mysql://...) copy
3. `node migrate.mjs`

End me "All done. Every count matches." aana chahiye. Output (password nahi hota usme) Claude ko bhej dijiye.

`.env` kisi ko mat bhejiye, aur GitHub par mat daaliye.

Dobara chalane par TiDB tables khali hokar fresh copy hoti hai, to switch se theek pehle ek baar aur chala sakte hain.
