import unittest

from functions.towns import normalize_town, town_from_address, to_latin


class TownNormalizationTests(unittest.TestCase):
    def test_latin_cyrillic_case_and_whitespace(self):
        self.assertEqual(normalize_town("  БЕОГРАД  "), "beograd")
        self.assertEqual(normalize_town(" Novi   Sad "), "novi sad")
        self.assertEqual(normalize_town("NÓVI SÁD"), "novi sad")

    def test_belgrade_alias(self):
        self.assertEqual(normalize_town("Belgrade"), "beograd")

    def test_uppercase_cyrillic_conversion(self):
        self.assertEqual(to_latin("БЕОГРАД"), "BEOGRAD")

    def test_postcode_fallback(self):
        self.assertEqual(
            town_from_address({"Town": "", "Postcode": "11000"}),
            "beograd",
        )

    def test_coordinate_fallback(self):
        self.assertEqual(
            town_from_address({"Town": None, "Latitude": 45.2671, "Longitude": 19.8335}),
            "novi sad",
        )

    def test_missing_town_and_coordinates(self):
        self.assertEqual(town_from_address({}), "")


if __name__ == "__main__":
    unittest.main()
