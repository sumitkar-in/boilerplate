import base64
import shutil
import unittest

from knowledge_ai.ocr import read_text


class OcrTests(unittest.TestCase):
    def test_refuses_what_is_not_an_image(self):
        for bad in ("@@@", base64.b64encode(b"%PDF-1.7").decode()):
            with self.assertRaises(ValueError):
                read_text(bad)

    @unittest.skipUnless(shutil.which("tesseract"), "tesseract is not installed")
    def test_reads_a_blank_image_as_no_text(self):
        png = (
            "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAKUlEQVR4nO3MQREAAAwCIPuX1hD77SAA"
            "6VEEAoFAIBAIBAKBQCAQfA8Gpwvw4pr3blgAAAAASUVORK5CYII="
        )
        self.assertEqual(read_text(png), "")
