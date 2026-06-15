import logging
from sqlalchemy import create_engine, text
from backend.core.config import get_settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("migration")

def run_migration():
    settings = get_settings()
    engine = create_engine(settings.DATABASE_URL)
    
    with engine.begin() as conn:
        # Check if column osm_id exists
        result = conn.execute(text("""
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name = 'toilets' AND column_name = 'osm_id';
        """)).fetchone()
        
        if result:
            logger.info("Found column 'osm_id'. Renaming it to 'external_id'...")
            conn.execute(text("ALTER TABLE toilets RENAME COLUMN osm_id TO external_id;"))
            logger.info("Column renamed successfully.")
        else:
            logger.info("Column 'osm_id' not found (it may have already been renamed or table doesn't exist yet).")

if __name__ == "__main__":
    run_migration()
