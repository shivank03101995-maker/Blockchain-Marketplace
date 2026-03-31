import express from 'express';
import { MongoClient } from 'mongodb';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const router = express.Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });
dotenv.config();

const STATE_DB_URI = process.env.STATE_DATABASE_URI || 'mongodb://192.168.10.226:27017';
const STATE_DB_NAME = process.env.STATE_DATABASE_NAME || 'StateDatabase';
const STATE_DB_COLLECTION = process.env.STATE_DATABASE_COLLECTION || 'state';
const STATE_DB_PORT = process.env.STATE_DATABASE_PORT || 3001;

let clientPromise = null;

async function getCollection() {
  try {
    if (!clientPromise) {
      const client = new MongoClient(STATE_DB_URI, {
        serverSelectionTimeoutMS: 5000,
      });
      clientPromise = client.connect();
    }

    const client = await clientPromise;
    return client.db(STATE_DB_NAME).collection(STATE_DB_COLLECTION);
  } catch (error) {
    clientPromise = null;
    throw error;
  }
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeName(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ');
}

async function getStateByName(collection, stateName) {
  const normalizedStateName = normalizeName(stateName);
  return collection.findOne({
    'Town-Village Name': { $regex: new RegExp(`^${escapeRegex(normalizedStateName)}$`, 'i') },
    'District Code': 0,
    'Town-Village Code': 0,
  });
}

async function getDistrictByName(collection, stateCode, districtName) {
  const normalizedDistrictName = normalizeName(districtName);
  return collection.findOne({
    'State Code': stateCode,
    'Town-Village Name': { $regex: new RegExp(`^${escapeRegex(normalizedDistrictName)}$`, 'i') },
    'District Code': { $ne: 0 },
    'Sub District Code': 0,
    'Town-Village Code': 0,
  });
}

async function getTehsilByName(collection, stateCode, districtCode, tehsilName) {
  const normalizedTehsilName = normalizeName(tehsilName);
  return collection.findOne({
    'State Code': stateCode,
    'District Code': districtCode,
    'Town-Village Name': { $regex: new RegExp(`^${escapeRegex(normalizedTehsilName)}$`, 'i') },
    'Sub District Code': { $ne: 0 },
    'Town-Village Code': 0,
  });
}

function uniqueSorted(items, keyBuilder, sortKey) {
  return Array.from(new Map(items.map((item) => [keyBuilder(item), item])).values()).sort((a, b) =>
    String(a[sortKey]).localeCompare(String(b[sortKey]))
  );
}

function buildHierarchy({ districts, tehsils, villages }) {
  const districtList = uniqueSorted(
    districts
      .filter((item) => item.districtCode && item.districtName)
      .map((item) => ({
        districtCode: item.districtCode,
        districtName: item.districtName,
      })),
    (item) => `${item.districtCode}-${item.districtName}`,
    'districtName'
  );

  const tehsilList = uniqueSorted(
    tehsils
      .filter((item) => item.districtCode && item.tehsilCode && item.tehsilName)
      .map((item) => ({
        districtCode: item.districtCode,
        tehsilCode: item.tehsilCode,
        tehsilName: item.tehsilName,
      })),
    (item) => `${item.districtCode}-${item.tehsilCode}-${item.tehsilName}`,
    'tehsilName'
  );

  const villageList = uniqueSorted(
    villages
      .filter((item) => item.districtCode && item.tehsilCode && item.villageCode && item.villageName)
      .map((item) => ({
        districtCode: item.districtCode,
        tehsilCode: item.tehsilCode,
        villageCode: item.villageCode,
        villageName: item.villageName,
      })),
    (item) => `${item.districtCode}-${item.tehsilCode}-${item.villageCode}-${item.villageName}`,
    'villageName'
  );

  return districtList.map((district) => {
    const districtTehsils = tehsilList
      .filter((tehsil) => tehsil.districtCode === district.districtCode)
      .map((tehsil) => ({
        tehsilCode: tehsil.tehsilCode,
        tehsilName: tehsil.tehsilName,
        villages: villageList.filter(
          (village) =>
            village.districtCode === district.districtCode &&
            village.tehsilCode === tehsil.tehsilCode
        ).map((village) => ({
          villageCode: village.villageCode,
          villageName: village.villageName,
        })),
      }));

    return {
      districtCode: district.districtCode,
      districtName: district.districtName,
      tehsils: districtTehsils,
    };
  });
}

router.get('/states', async (req, res) => {
  try {
    const collection = await getCollection();
    const data = await collection
      .find({
        'District Code': 0,
        'Town-Village Code': 0
      })
      .project({
        _id: 0,
        stateCode: '$State Code',
        stateName: '$Town-Village Name'
      })
      .toArray();

    const unique = Array.from(
      new Map(
        data
          .filter((item) => item.stateCode && item.stateName)
          .map((item) => [`${item.stateCode}-${item.stateName}`, item])
      ).values()
    );

    res.json(unique.sort((a, b) => a.stateName.localeCompare(b.stateName)));
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Could not fetch states',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined
    });
  }
});

router.get('/districts/:stateCode', async (req, res) => {
  try {
    const stateCode = Number.parseInt(req.params.stateCode, 10);
    const collection = await getCollection();
    const data = await collection
      .find({
        'State Code': stateCode,
        'District Code': { $ne: 0 },
        'Sub District Code': 0,
        'Town-Village Code': 0
      })
      .project({
        _id: 0,
        districtCode: '$District Code',
        districtName: '$Town-Village Name'
      })
      .toArray();

    res.json(
      data
        .filter((item) => item.districtCode && item.districtName)
        .sort((a, b) => a.districtName.localeCompare(b.districtName))
    );
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Could not fetch districts',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined
    });
  }
});

router.get('/districts/by-state-name/:stateName', async (req, res) => {
  try {
    const collection = await getCollection();
    const stateRecord = await getStateByName(collection, req.params.stateName);

    if (!stateRecord) {
      return res.status(404).json({
        success: false,
        message: 'State not found',
      });
    }

    const data = await collection
      .find({
        'State Code': stateRecord['State Code'],
        'District Code': { $ne: 0 },
        'Sub District Code': 0,
        'Town-Village Code': 0
      })
      .project({
        _id: 0,
        districtCode: '$District Code',
        districtName: '$Town-Village Name'
      })
      .toArray();

    res.json(
      data
        .filter((item) => item.districtCode && item.districtName)
        .sort((a, b) => a.districtName.localeCompare(b.districtName))
    );
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Could not fetch districts by state name',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined
    });
  }
});

router.get('/tehsils/:stateCode/:districtCode', async (req, res) => {
  try {
    const stateCode = Number.parseInt(req.params.stateCode, 10);
    const districtCode = Number.parseInt(req.params.districtCode, 10);
    const collection = await getCollection();
    const data = await collection
      .find({
        'State Code': stateCode,
        'District Code': districtCode,
        'Sub District Code': { $ne: 0 },
        'Town-Village Code': 0
      })
      .project({
        _id: 0,
        tehsilCode: '$Sub District Code',
        tehsilName: '$Town-Village Name'
      })
      .toArray();

    const unique = Array.from(
      new Map(
        data
          .filter((item) => item.tehsilCode && item.tehsilName)
          .map((item) => [`${item.tehsilCode}-${item.tehsilName}`, item])
      ).values()
    );

    res.json(unique.sort((a, b) => a.tehsilName.localeCompare(b.tehsilName)));
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Could not fetch tehsils',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined
    });
  }
});

router.get('/tehsils/by-name', async (req, res) => {
  try {
    const { stateName, districtName } = req.query;
    const collection = await getCollection();
    const stateRecord = await getStateByName(collection, stateName);

    if (!stateRecord) {
      return res.status(404).json({ success: false, message: 'State not found' });
    }

    const districtRecord = await getDistrictByName(
      collection,
      stateRecord['State Code'],
      districtName
    );

    if (!districtRecord) {
      return res.status(404).json({ success: false, message: 'District not found' });
    }

    const data = await collection
      .find({
        'State Code': stateRecord['State Code'],
        'District Code': districtRecord['District Code'],
        'Sub District Code': { $ne: 0 },
        'Town-Village Code': 0
      })
      .project({
        _id: 0,
        tehsilCode: '$Sub District Code',
        tehsilName: '$Town-Village Name'
      })
      .toArray();

    const unique = Array.from(
      new Map(
        data
          .filter((item) => item.tehsilCode && item.tehsilName)
          .map((item) => [`${item.tehsilCode}-${item.tehsilName}`, item])
      ).values()
    );

    res.json(unique.sort((a, b) => a.tehsilName.localeCompare(b.tehsilName)));
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Could not fetch tehsils by name',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined
    });
  }
});

router.get('/villages/:stateCode/:districtCode/:tehsilCode', async (req, res) => {
  try {
    const stateCode = Number.parseInt(req.params.stateCode, 10);
    const districtCode = Number.parseInt(req.params.districtCode, 10);
    const tehsilCode = Number.parseInt(req.params.tehsilCode, 10);
    const collection = await getCollection();
    const data = await collection
      .find({
        'State Code': stateCode,
        'District Code': districtCode,
        'Sub District Code': tehsilCode,
        'Town-Village Code': { $ne: 0 }
      })
      .project({
        _id: 0,
        villageCode: '$Town-Village Code',
        villageName: '$Town-Village Name'
      })
      .toArray();

    const unique = Array.from(
      new Map(
        data
          .filter((item) => item.villageCode && item.villageName)
          .map((item) => [`${item.villageCode}-${item.villageName}`, item])
      ).values()
    );

    res.json(unique.sort((a, b) => a.villageName.localeCompare(b.villageName)));
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Could not fetch villages',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined
    });
  }
});

router.get('/villages/by-name', async (req, res) => {
  try {
    const { stateName, districtName, tehsilName } = req.query;
    const collection = await getCollection();
    const stateRecord = await getStateByName(collection, stateName);

    if (!stateRecord) {
      return res.status(404).json({ success: false, message: 'State not found' });
    }

    const districtRecord = await getDistrictByName(
      collection,
      stateRecord['State Code'],
      districtName
    );

    if (!districtRecord) {
      return res.status(404).json({ success: false, message: 'District not found' });
    }

    const tehsilRecord = await getTehsilByName(
      collection,
      stateRecord['State Code'],
      districtRecord['District Code'],
      tehsilName
    );

    if (!tehsilRecord) {
      return res.status(404).json({ success: false, message: 'Tehsil not found' });
    }

    const data = await collection
      .find({
        'State Code': stateRecord['State Code'],
        'District Code': districtRecord['District Code'],
        'Sub District Code': tehsilRecord['Sub District Code'],
        'Town-Village Code': { $ne: 0 }
      })
      .project({
        _id: 0,
        villageCode: '$Town-Village Code',
        villageName: '$Town-Village Name'
      })
      .toArray();

    const unique = Array.from(
      new Map(
        data
          .filter((item) => item.villageCode && item.villageName)
          .map((item) => [`${item.villageCode}-${item.villageName}`, item])
      ).values()
    );

    res.json(unique.sort((a, b) => a.villageName.localeCompare(b.villageName)));
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Could not fetch villages by name',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined
    });
  }
});

router.get('/hierarchy/by-state-name/:stateName', async (req, res) => {
  try {
    const collection = await getCollection();
    const stateRecord = await getStateByName(collection, req.params.stateName);

    if (!stateRecord) {
      return res.status(404).json({
        success: false,
        message: 'State not found',
      });
    }

    const districtRecords = await collection
      .find({
        'State Code': stateRecord['State Code'],
        'District Code': { $ne: 0 },
        'Sub District Code': 0,
        'Town-Village Code': 0,
      })
      .project({
        _id: 0,
        districtCode: '$District Code',
        districtName: '$Town-Village Name',
      })
      .toArray();

    const tehsilRecords = await collection
      .find({
        'State Code': stateRecord['State Code'],
        'District Code': { $ne: 0 },
        'Sub District Code': { $ne: 0 },
        'Town-Village Code': 0,
      })
      .project({
        _id: 0,
        districtCode: '$District Code',
        tehsilCode: '$Sub District Code',
        tehsilName: '$Town-Village Name',
      })
      .toArray();

    const villageRecords = await collection
      .find({
        'State Code': stateRecord['State Code'],
        'District Code': { $ne: 0 },
        'Sub District Code': { $ne: 0 },
        'Town-Village Code': { $ne: 0 },
      })
      .project({
        _id: 0,
        districtCode: '$District Code',
        tehsilCode: '$Sub District Code',
        villageCode: '$Town-Village Code',
        villageName: '$Town-Village Name',
      })
      .toArray();

    res.json({
      stateCode: stateRecord['State Code'],
      stateName: stateRecord['Town-Village Name'],
      districts: buildHierarchy({
        districts: districtRecords,
        tehsils: tehsilRecords,
        villages: villageRecords,
      }),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Could not fetch hierarchy by state name',
      error: process.env.NODE_ENV !== 'production' ? error.message : undefined,
    });
  }
});

export default router;

if (process.argv[1] === __filename) {
  const app = express();
  app.use(cors({ origin: process.env.CORS_ORIGIN || '*', credentials: true }));
  app.use(express.json());
  app.use('/api/location-db', router);
  app.get('/health', (req, res) => {
    res.json({
      success: true,
      message: 'Location database API is running',
      timestamp: new Date().toISOString(),
    });
  });

  app.listen(STATE_DB_PORT, () => {
    console.log(`Location database API listening on http://localhost:${STATE_DB_PORT}`);
  });
}
