// The integration suite must never consume the configured database's rate limits.
process.env.UPSTASH_REDIS_REST_URL = ''
process.env.UPSTASH_REDIS_REST_TOKEN = ''
process.env.RAZORPAY_MODE = 'test'
process.env.RAZORPAY_KEY_ID = ''
process.env.RAZORPAY_KEY_SECRET = ''
process.env.SMTP_USER = ''
process.env.SMTP_APP_PASSWORD = ''
process.env.AI_API_KEY = ''
