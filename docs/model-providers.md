# Model Providers — planned

AI adapter هنوز پیاده‌سازی نشده و به API key نیاز ندارد. مسیر بک‌تست باید بدون Provider کار کند.

در فاز بعد، adapter باید timeout، retry محدود، request budget/cost metadata در صورت ارائه، schema-validated JSON، redaction و error states داشته باشد. خروجی LLM یک پیشنهاد StrategySpec است، نه کد اجرایی. Ambiguity باید به سؤال/فرض آشکار تبدیل شود. Prompt injection یا محتوای import شده نباید ابزار حساس را فعال کند.
